'use strict';
const crypto=require('node:crypto');
const bcrypt=require('bcryptjs');
const {pool}=require('../../database/pool');
const {HttpError}=require('../../utils/http-error');

async function createClient(orgPublicId,actorId,input){
 const c=await pool.getConnection();
 const clientId='bb_'+crypto.randomBytes(18).toString('hex');
 const secret=crypto.randomBytes(32).toString('base64url');
 const secretHash=await bcrypt.hash(secret,12);
 try{
  await c.beginTransaction();
  const [org]=await c.execute("SELECT id FROM organizations WHERE public_id=? AND organization_type='HOSPITAL' AND status='ACTIVE' FOR UPDATE",[orgPublicId]);
  if(!org[0])throw new HttpError(404,'ACTIVE_HOSPITAL_NOT_FOUND','An active hospital organization is required to create an ERP/HIS client.');
  const [r]=await c.execute("INSERT INTO api_clients (public_id,organization_id,client_name,client_id,status,environment,created_by_user_id) VALUES (UUID(),?,?,?,'ACTIVE',?,?)",[org[0].id,input.clientName,clientId,input.environment||'SANDBOX',actorId]);
  for(const scope of input.scopes) await c.execute("INSERT INTO api_client_scopes (api_client_id,scope_code) VALUES (?,?)",[r.insertId,scope]);
  await c.execute("INSERT INTO api_client_secrets (api_client_id,secret_hash,label,expires_at) VALUES (?,?,?,?)",[r.insertId,secretHash,'initial',input.expiresAt?new Date(input.expiresAt):null]);
  const [rows]=await c.execute("SELECT public_id AS publicId,client_name AS clientName,client_id AS clientId,status,environment,created_at AS createdAt FROM api_clients WHERE id=?",[r.insertId]);
  await c.commit();
  return {...rows[0],clientSecret:secret,secretWarning:'This secret is shown once. Store it in your approved secrets manager; it cannot be retrieved later.'};
 }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
}
async function listClients(orgPublicId){
 const [rows]=await pool.execute("SELECT c.public_id AS publicId,c.client_name AS clientName,c.client_id AS clientId,c.status,c.environment,c.created_at AS createdAt,GROUP_CONCAT(s.scope_code ORDER BY s.scope_code) AS scopes FROM api_clients c JOIN organizations o ON o.id=c.organization_id LEFT JOIN api_client_scopes s ON s.api_client_id=c.id WHERE o.public_id=? GROUP BY c.id ORDER BY c.created_at DESC",[orgPublicId]);return rows;
}
async function rotateSecret(orgPublicId,publicId){
 const c=await pool.getConnection();
 const secret=crypto.randomBytes(32).toString('base64url');
 const secretHash=await bcrypt.hash(secret,12);
 try{
  await c.beginTransaction();
  const [rows]=await c.execute("SELECT id,status FROM api_clients WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) FOR UPDATE",[publicId,orgPublicId]);
  const client=rows[0];if(!client)throw new HttpError(404,'API_CLIENT_NOT_FOUND','API client not found in this organization.');
  if(client.status!=='ACTIVE')throw new HttpError(409,'API_CLIENT_NOT_ACTIVE','Only active API clients can rotate credentials.');
  await c.execute("UPDATE api_client_secrets SET revoked_at=UTC_TIMESTAMP(3) WHERE api_client_id=? AND revoked_at IS NULL",[client.id]);
  await c.execute("INSERT INTO api_client_secrets (api_client_id,secret_hash,label) VALUES (?,?,?)",[client.id,secretHash,'rotated']);
  await c.commit();
  return {publicId,clientSecret:secret,secretWarning:'This secret is shown once. Update the ERP/HIS secret store immediately.'};
 }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
}
async function revokeClient(orgPublicId,publicId){
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute("SELECT id FROM api_clients WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) FOR UPDATE",[publicId,orgPublicId]);
  if(!rows[0])throw new HttpError(404,'API_CLIENT_NOT_FOUND','API client not found in this organization.');
  await c.execute("UPDATE api_clients SET status='REVOKED' WHERE id=?",[rows[0].id]);
  await c.execute("UPDATE api_client_secrets SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE api_client_id=?",[rows[0].id]);
  await c.commit();return {publicId,status:'REVOKED'};
 }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
}
module.exports={createClient,listClients,rotateSecret,revokeClient};
