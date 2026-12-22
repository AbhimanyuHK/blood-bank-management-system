'use strict';

const bcrypt = require('bcryptjs');
const { pool } = require('../../database/pool');
const { env } = require('../../config/env');
const { HttpError } = require('../../utils/http-error');
const { createAccessToken, createRefreshToken, hashToken, createSessionId } = require('../../utils/tokens');

const REFRESH_COOKIE = 'bb_refresh';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  };
}

async function register(input) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO users (public_id, email, phone_e164, full_name, account_status) VALUES (UUID(), ?, ?, ?, ?)',
      [input.email || null, input.phoneE164 || null, input.fullName, 'PENDING_VERIFICATION']
    );
    const passwordHash = await bcrypt.hash(input.password, 12);
    await connection.execute(
      'INSERT INTO user_credentials (user_id, credential_type, credential_hash) VALUES (?, ?, ?)',
      [result.insertId, 'PASSWORD', passwordHash]
    );
    await connection.commit();
    return { id: result.insertId, status: 'PENDING_VERIFICATION' };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'ACCOUNT_ALREADY_EXISTS', 'An account with that email or phone already exists.');
    throw error;
  } finally { connection.release(); }
}

async function issueSession(user) {
  const sessionId = createSessionId();
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000);
  await pool.execute(
    'INSERT INTO refresh_tokens (user_id, token_hash, token_family_id, expires_at) VALUES (?, ?, ?, ?)',
    [user.id, hashToken(refreshToken), sessionId, expiresAt]
  );
  return {
    accessToken: createAccessToken({ id: user.id, publicId: user.public_id, sessionId }),
    refreshToken
  };
}

async function login(input) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.public_id, u.account_status, c.credential_hash
       FROM users u
       JOIN user_credentials c ON c.user_id = u.id
      WHERE c.credential_type = 'PASSWORD'
        AND c.revoked_at IS NULL
        AND ((u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
          OR (u.phone_e164 IS NOT NULL AND u.phone_e164 = ?))
      LIMIT 1`,
    [input.identifier, input.identifier]
  );
  const user = rows[0];
  const valid = user ? await bcrypt.compare(input.password, user.credential_hash) : await bcrypt.compare(input.password, '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy');
  if (!user || !valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'The supplied credentials are invalid.');
  if (user.account_status !== 'ACTIVE') throw new HttpError(403, 'ACCOUNT_NOT_ACTIVE', 'The account must be verified and activated before login.');
  const session = await issueSession(user);
  return { accessToken: session.accessToken, refreshToken: session.refreshToken };
}

async function rotateRefreshToken(rawToken) {
  if (!rawToken) throw new HttpError(401, 'UNAUTHENTICATED', 'A refresh session is required.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id, user_id, token_family_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ? FOR UPDATE',
      [hashToken(rawToken)]
    );
    const current = rows[0];
    if (!current) throw new HttpError(401, 'UNAUTHENTICATED', 'The refresh session is invalid.');
    if (current.revoked_at) {
      await connection.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW(3)) WHERE token_family_id = ?', [current.token_family_id]);
      await connection.commit();
      throw new HttpError(401, 'SESSION_REUSE_DETECTED', 'The refresh session is no longer valid.');
    }
    if (new Date(current.expires_at).getTime() <= Date.now()) throw new HttpError(401, 'UNAUTHENTICATED', 'The refresh session has expired.');

    const [users] = await connection.execute(
      'SELECT id, public_id, account_status FROM users WHERE id = ? LIMIT 1',
      [current.user_id]
    );
    const user = users[0];
    if (!user || user.account_status !== 'ACTIVE') throw new HttpError(401, 'UNAUTHENTICATED', 'The account is unavailable.');

    const nextToken = createRefreshToken();
    const [insert] = await connection.execute(
      'INSERT INTO refresh_tokens (user_id, token_hash, token_family_id, expires_at) VALUES (?, ?, ?, ?)',
      [user.id, hashToken(nextToken), current.token_family_id, new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000)]
    );
    await connection.execute(
      'UPDATE refresh_tokens SET revoked_at = NOW(3), replaced_by_token_id = ? WHERE id = ? AND revoked_at IS NULL',
      [insert.insertId, current.id]
    );
    await connection.commit();
    return {
      accessToken: createAccessToken({ id: user.id, publicId: user.public_id, sessionId: current.token_family_id }),
      refreshToken: nextToken
    };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally { connection.release(); }
}

async function logout(rawToken) {
  if (!rawToken) return;
  await pool.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW(3)) WHERE token_hash = ?', [hashToken(rawToken)]);
}


async function getIdentity(userId) {
 const [rows]=await pool.execute(`
 SELECT r.code roleCode,r.scope_type scopeType,o.public_id organizationPublicId,o.display_name organizationName,
 o.organization_type organizationType,o.status organizationStatus,b.public_id branchPublicId,b.name branchName,p.code permissionCode
 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id AND r.is_active=TRUE
 LEFT JOIN organizations o ON o.id=ura.organization_id
 LEFT JOIN organization_memberships om ON om.organization_id=ura.organization_id AND om.user_id=ura.user_id AND om.membership_status='ACTIVE'
 LEFT JOIN blood_bank_branches b ON b.id=ura.branch_id AND b.organization_id=ura.organization_id AND b.status='ACTIVE'
 LEFT JOIN role_permissions rp ON rp.role_id=r.id LEFT JOIN permissions p ON p.id=rp.permission_id
 WHERE ura.user_id=? AND ura.revoked_at IS NULL AND
 (r.scope_type='PLATFORM' OR (om.id IS NOT NULL AND o.status='ACTIVE'))
 ORDER BY o.display_name,b.name,r.code,p.code`,[userId]);
 const orgs=new Map(),platformRoles=new Set(),platformPermissions=new Set();
 for(const row of rows){
  if(row.scopeType==='PLATFORM'){platformRoles.add(row.roleCode);if(row.permissionCode)platformPermissions.add(row.permissionCode);continue;}
  if(!orgs.has(row.organizationPublicId))orgs.set(row.organizationPublicId,{publicId:row.organizationPublicId,name:row.organizationName,organizationType:row.organizationType,status:row.organizationStatus,roles:[],branches:[],permissions:[]});
  const org=orgs.get(row.organizationPublicId);
  if(!org.roles.includes(row.roleCode))org.roles.push(row.roleCode);
  if(row.branchPublicId&&!org.branches.some(b=>b.publicId===row.branchPublicId))org.branches.push({publicId:row.branchPublicId,name:row.branchName});
  if(row.permissionCode&&!org.permissions.includes(row.permissionCode))org.permissions.push(row.permissionCode);
 }
 const demoSuperUserMode=env.demoSuperUserMode;
 if(demoSuperUserMode) {
  const [demoPermissions]=await pool.execute("SELECT code FROM permissions WHERE code NOT LIKE 'platform.%' AND code NOT LIKE 'request.hospital.%' AND code<>'delivery.confirm'");
  const permissionCodes=demoPermissions.map(x=>x.code);
  for(const org of orgs.values()) {
   if(org.organizationType==='BLOOD_BANK' && org.roles.includes('BLOOD_BANK_SUPER_USER')) {
    org.permissions=[...new Set([...org.permissions,...permissionCodes])];
    org.demoSuperUserMode=true;
   }
  }
 }
 const [users]=await pool.execute('SELECT public_id AS userId,full_name AS fullName,email,phone_e164 AS phoneE164,account_status AS accountStatus FROM users WHERE id=?',[userId]);
 return {...(users[0]||{}),demoSuperUserMode,platformRoles:[...platformRoles],platformPermissions:[...platformPermissions],organizations:[...orgs.values()]};
}
module.exports = { register, login, rotateRefreshToken, logout, cookieOptions, REFRESH_COOKIE, getIdentity };
