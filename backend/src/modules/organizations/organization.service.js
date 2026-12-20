'use strict';
const { pool } = require('../../database/pool');
const { HttpError } = require('../../utils/http-error');

const duplicate = (error, message) => {
  if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'RESOURCE_ALREADY_EXISTS', message);
  throw error;
};
async function createOrganization(input, actorUserId) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.execute(
      `INSERT INTO organizations (public_id, organization_type, legal_name, display_name, registration_number, status, email, phone_e164, address_line_1, address_line_2, city, state_or_region, postal_code, country_code, timezone)
       VALUES (UUID(), ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [input.organizationType,input.legalName,input.displayName,input.registrationNumber||null,input.email||null,input.phoneE164||null,input.addressLine1||null,input.addressLine2||null,input.city||null,input.stateOrRegion||null,input.postalCode||null,input.countryCode||null,input.timezone]
    );
    const id = r.insertId;
    if (input.organizationType === 'BLOOD_BANK') {
      await c.execute('INSERT INTO blood_banks (organization_id, license_number, license_valid_until, operational_contact_user_id) VALUES (?, ?, ?, ?)', [id,input.licenseNumber||null,input.licenseValidUntil||null,actorUserId]);
    } else {
      await c.execute('INSERT INTO hospitals (organization_id, facility_code, facility_type, license_number, license_valid_until) VALUES (?, ?, ?, ?, ?)', [id,input.facilityCode||null,input.facilityType||'GENERAL',input.licenseNumber||null,input.licenseValidUntil||null]);
    }
    await c.execute("INSERT INTO organization_memberships (organization_id,user_id,membership_status,joined_at) VALUES (?,?,'ACTIVE',NOW(3))",[id,actorUserId]);
    const roleCode = input.organizationType === 'BLOOD_BANK' ? 'BLOOD_BANK_ADMIN' : 'HOSPITAL_ADMIN';
    const [roles] = await c.execute('SELECT id FROM roles WHERE code = ? AND scope_type = \'ORGANIZATION\' AND is_active = TRUE',[roleCode]);
    if (roles[0]) await c.execute('INSERT INTO user_role_assignments (user_id,role_id,organization_id,assigned_by_user_id) VALUES (?,?,?,?)',[actorUserId,roles[0].id,id,actorUserId]);
    await c.commit();
    const [rows] = await pool.execute('SELECT public_id AS publicId, organization_type AS organizationType, legal_name AS legalName, display_name AS displayName, status, created_at AS createdAt FROM organizations WHERE id = ?',[id]);
    return rows[0];
  } catch(e) { await c.rollback().catch(()=>{}); duplicate(e,'An organization with this registration or facility identifier already exists.'); }
  finally { c.release(); }
}
async function getOrganization(publicId) {
  const [rows] = await pool.execute(`SELECT o.public_id AS publicId,o.organization_type AS organizationType,o.legal_name AS legalName,o.display_name AS displayName,o.registration_number AS registrationNumber,o.status,o.email,o.phone_e164 AS phoneE164,o.address_line_1 AS addressLine1,o.address_line_2 AS addressLine2,o.city,o.state_or_region AS stateOrRegion,o.postal_code AS postalCode,o.country_code AS countryCode,o.timezone,o.created_at AS createdAt
    FROM organizations o WHERE o.public_id = ? LIMIT 1`,[publicId]);
  if (!rows[0]) throw new HttpError(404,'ORGANIZATION_NOT_FOUND','The organization was not found.');
  return rows[0];
}
async function updateOrganization(publicId, input) {
  const columns = {legalName:'legal_name',displayName:'display_name',email:'email',phoneE164:'phone_e164',addressLine1:'address_line_1',addressLine2:'address_line_2',city:'city',stateOrRegion:'state_or_region',postalCode:'postal_code',countryCode:'country_code',timezone:'timezone'};
  const entries = Object.entries(input);
  const sql = entries.map(([k]) => columns[k] + ' = ?').join(', ');
  const values = entries.map(([,v]) => v);
  const [r] = await pool.execute('UPDATE organizations SET '+sql+' WHERE public_id = ?',[...values,publicId]);
  if (!r.affectedRows) throw new HttpError(404,'ORGANIZATION_NOT_FOUND','The organization was not found.');
  return getOrganization(publicId);
}
async function createBranch(organizationPublicId,input) {
  const [orgs] = await pool.execute("SELECT id FROM organizations WHERE public_id = ? AND organization_type = 'BLOOD_BANK' LIMIT 1",[organizationPublicId]);
  if (!orgs[0]) throw new HttpError(404,'BLOOD_BANK_NOT_FOUND','The blood bank organization was not found.');
  try {
    const [r] = await pool.execute(`INSERT INTO blood_bank_branches (public_id,organization_id,branch_code,name,address_line_1,address_line_2,city,state_or_region,postal_code,country_code,timezone,contact_email,contact_phone_e164,status)
      VALUES (UUID(),?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_APPROVAL')`,[orgs[0].id,input.branchCode,input.name,input.addressLine1||null,input.addressLine2||null,input.city||null,input.stateOrRegion||null,input.postalCode||null,input.countryCode||null,input.timezone,input.contactEmail||null,input.contactPhoneE164||null]);
    const [rows] = await pool.execute('SELECT public_id AS publicId,branch_code AS branchCode,name,status,city,state_or_region AS stateOrRegion,created_at AS createdAt FROM blood_bank_branches WHERE id = ?',[r.insertId]);
    return rows[0];
  } catch(e) { duplicate(e,'A branch with this code already exists in this blood bank.'); }
}
async function listBranches(organizationPublicId) {
  const [rows] = await pool.execute(`SELECT b.public_id AS publicId,b.branch_code AS branchCode,b.name,b.status,b.city,b.state_or_region AS stateOrRegion,b.timezone FROM blood_bank_branches b JOIN organizations o ON o.id=b.organization_id WHERE o.public_id=? ORDER BY b.name`,[organizationPublicId]);
  return rows;
}
async function addMembership(organizationPublicId,userPublicId) {
  const [orgs] = await pool.execute('SELECT id FROM organizations WHERE public_id=?',[organizationPublicId]);
  const [users] = await pool.execute('SELECT id FROM users WHERE public_id=?',[userPublicId]);
  if (!orgs[0] || !users[0]) throw new HttpError(404,'RESOURCE_NOT_FOUND','The organization or user was not found.');
  try {
    const [r] = await pool.execute("INSERT INTO organization_memberships (organization_id,user_id,membership_status) VALUES (?,?,'INVITED')",[orgs[0].id,users[0].id]);
    return {membershipId:r.insertId,userPublicId,status:'INVITED'};
  } catch(e) { duplicate(e,'The user already has an active membership in this organization.'); }
}
async function updateMembership(organizationPublicId,membershipId,status) {
  const [r] = await pool.execute(`UPDATE organization_memberships om JOIN organizations o ON o.id=om.organization_id
    SET om.membership_status=?, om.joined_at=CASE WHEN ?='ACTIVE' THEN COALESCE(om.joined_at,NOW(3)) ELSE om.joined_at END,
    om.ended_at=CASE WHEN ?='ENDED' THEN NOW(3) WHEN ?='ACTIVE' THEN NULL ELSE om.ended_at END
    WHERE o.public_id=? AND om.id=?`,[status,status,status,status,organizationPublicId,membershipId]);
  if (!r.affectedRows) throw new HttpError(404,'MEMBERSHIP_NOT_FOUND','The membership was not found.');
  return {membershipId,status};
}
async function assignRole(organizationPublicId,input,actorUserId) {
  const [rows] = await pool.execute(`SELECT u.id AS userId,r.id AS roleId,r.scope_type AS scopeType,o.id AS organizationId,b.id AS branchId
    FROM organizations o JOIN users u ON u.public_id=?
    JOIN organization_memberships m ON m.organization_id=o.id AND m.user_id=u.id AND m.membership_status='ACTIVE'
    JOIN roles r ON r.code=? AND r.is_active=TRUE
    LEFT JOIN blood_bank_branches b ON b.public_id=? AND b.organization_id=o.id
    WHERE o.public_id=? LIMIT 1`,[input.userPublicId,input.roleCode,input.branchPublicId||null,organizationPublicId]);
  const row=rows[0];
  if (!row || row.scopeType !== 'ORGANIZATION' || (input.branchPublicId && !row.branchId)) throw new HttpError(422,'INVALID_ROLE_ASSIGNMENT','The user must have an active membership and the role/branch must belong to this organization.');
  if (row.roleCode === 'PLATFORM_SUPER_ADMIN') throw new HttpError(422,'INVALID_ROLE_SCOPE','Platform roles cannot be assigned within an organization.');
  try {
    await pool.execute('INSERT INTO user_role_assignments (user_id,role_id,organization_id,branch_id,assigned_by_user_id) VALUES (?,?,?,?,?)',[row.userId,row.roleId,row.organizationId,row.branchId||null,actorUserId]);
    return {userPublicId:input.userPublicId,roleCode:input.roleCode,branchPublicId:input.branchPublicId||null};
  } catch(e) { duplicate(e,'This role assignment already exists.'); }
}
async function listRoles() {
  const [rows] = await pool.execute("SELECT code,name,scope_type AS scopeType,description FROM roles WHERE is_active=TRUE ORDER BY scope_type,name");
  return rows;
}
async function createDepartment(organizationPublicId,input) {
  const [orgs] = await pool.execute("SELECT organization_id FROM hospitals WHERE organization_id=(SELECT id FROM organizations WHERE public_id=? AND organization_type='HOSPITAL')",[organizationPublicId]);
  if (!orgs[0]) throw new HttpError(404,'HOSPITAL_NOT_FOUND','The hospital organization was not found.');
  try {
    const [r] = await pool.execute("INSERT INTO hospital_departments (public_id,hospital_id,department_code,name) VALUES (UUID(),?,?,?)",[orgs[0].organization_id,input.departmentCode,input.name]);
    const [rows] = await pool.execute('SELECT public_id AS publicId,department_code AS departmentCode,name,status FROM hospital_departments WHERE id=?',[r.insertId]);
    return rows[0];
  } catch(e) { duplicate(e,'A department with this code already exists in the hospital.'); }
}
async function listDepartments(organizationPublicId) {
  const [rows] = await pool.execute(`SELECT d.public_id AS publicId,d.department_code AS departmentCode,d.name,d.status
    FROM hospital_departments d JOIN hospitals h ON h.organization_id=d.hospital_id JOIN organizations o ON o.id=h.organization_id
    WHERE o.public_id=? ORDER BY d.name`,[organizationPublicId]);
  return rows;
}
module.exports = {createOrganization,getOrganization,updateOrganization,createBranch,listBranches,addMembership,updateMembership,assignRole,listRoles,createDepartment,listDepartments};
