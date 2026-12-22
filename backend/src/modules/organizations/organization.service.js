'use strict';
const {pool}=require('../../database/pool');
const {HttpError}=require('../../utils/http-error');
const duplicate=(error,message)=>{if(error.code==='ER_DUP_ENTRY')throw new HttpError(409,'RESOURCE_ALREADY_EXISTS',message);throw error;};
async function createOrganization(input,actorUserId){
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [r]=await c.execute(`INSERT INTO organizations (public_id,organization_type,legal_name,display_name,registration_number,status,email,phone_e164,address_line_1,address_line_2,city,state_or_region,postal_code,country_code,timezone) VALUES (UUID(),?,?,?,?, 'PENDING_APPROVAL',?,?,?,?,?,?,?,?,?)`,[input.organizationType,input.legalName,input.displayName,input.registrationNumber||null,input.email||null,input.phoneE164||null,input.addressLine1||null,input.addressLine2||null,input.city||null,input.stateOrRegion||null,input.postalCode||null,input.countryCode||null,input.timezone]);
  const id=r.insertId;
  if(input.organizationType==='BLOOD_BANK')await c.execute('INSERT INTO blood_banks (organization_id,license_number,license_valid_until,operational_contact_user_id) VALUES (?,?,?,?)',[id,input.licenseNumber||null,input.licenseValidUntil||null,actorUserId]);
  else await c.execute('INSERT INTO hospitals (organization_id,facility_code,facility_type,license_number,license_valid_until) VALUES (?,?,?,?,?)',[id,input.facilityCode||null,input.facilityType||'GENERAL',input.licenseNumber||null,input.licenseValidUntil||null]);
  await c.execute("INSERT INTO organization_memberships (organization_id,user_id,membership_status,joined_at) VALUES (?,?,'ACTIVE',NOW(3))",[id,actorUserId]);
  const roleCode=input.organizationType==='BLOOD_BANK'?'BLOOD_BANK_ADMIN':'HOSPITAL_ADMIN';
  const [roles]=await c.execute("SELECT id FROM roles WHERE code=? AND scope_type='ORGANIZATION' AND is_active=TRUE",[roleCode]);
  if(roles[0])await c.execute('INSERT INTO user_role_assignments (user_id,role_id,organization_id,assigned_by_user_id) VALUES (?,?,?,?)',[actorUserId,roles[0].id,id,actorUserId]);
  await c.commit();
  const [rows]=await pool.execute('SELECT public_id AS publicId,organization_type AS organizationType,legal_name AS legalName,display_name AS displayName,status,created_at AS createdAt FROM organizations WHERE id=?',[id]);return rows[0];
 }catch(e){await c.rollback().catch(()=>{});duplicate(e,'An organization with this registration or facility identifier already exists.');}finally{c.release();}
}
async function getOrganization(publicId){
 const [rows]=await pool.execute(`SELECT public_id AS publicId,organization_type AS organizationType,legal_name AS legalName,display_name AS displayName,registration_number AS registrationNumber,status,email,phone_e164 AS phoneE164,address_line_1 AS addressLine1,address_line_2 AS addressLine2,city,state_or_region AS stateOrRegion,postal_code AS postalCode,country_code AS countryCode,timezone,created_at AS createdAt FROM organizations WHERE public_id=? LIMIT 1`,[publicId]);
 if(!rows[0])throw new HttpError(404,'ORGANIZATION_NOT_FOUND','The organization was not found.');return rows[0];
}
async function updateOrganizationStatus(publicId,status){
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute('SELECT id FROM organizations WHERE public_id=? FOR UPDATE',[publicId]);
  if(!rows[0])throw new HttpError(404,'ORGANIZATION_NOT_FOUND','The organization was not found.');
  await c.execute('UPDATE organizations SET status=? WHERE id=?',[status,rows[0].id]);
  if(status!=='ACTIVE')await c.execute('UPDATE user_role_assignments SET revoked_at=NOW(3) WHERE organization_id=? AND revoked_at IS NULL',[rows[0].id]);
  await c.commit();
 }catch(error){await c.rollback().catch(()=>{});throw error;}finally{c.release();}
 return getOrganization(publicId);
}
async function updateBranchStatus(orgPublicId,branchPublicId,status){
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute('SELECT b.id FROM blood_bank_branches b JOIN organizations o ON o.id=b.organization_id WHERE o.public_id=? AND b.public_id=? FOR UPDATE',[orgPublicId,branchPublicId]);
  if(!rows[0])throw new HttpError(404,'BRANCH_NOT_FOUND','The branch was not found in this organization.');
  await c.execute('UPDATE blood_bank_branches SET status=? WHERE id=?',[status,rows[0].id]);
  if(status!=='ACTIVE')await c.execute('UPDATE user_role_assignments SET revoked_at=NOW(3) WHERE branch_id=? AND revoked_at IS NULL',[rows[0].id]);
  await c.commit();
 }catch(error){await c.rollback().catch(()=>{});throw error;}finally{c.release();}
 return {branchPublicId,status};
}
async function updateOrganization(publicId,input){
 const columns={legalName:'legal_name',displayName:'display_name',email:'email',phoneE164:'phone_e164',addressLine1:'address_line_1',addressLine2:'address_line_2',city:'city',stateOrRegion:'state_or_region',postalCode:'postal_code',countryCode:'country_code',timezone:'timezone'};
 const entries=Object.entries(input);const set=entries.map(([k])=>columns[k]+'=?').join(', ');
 const [r]=await pool.execute('UPDATE organizations SET '+set+' WHERE public_id=?',[...entries.map(([,v])=>v),publicId]);
 if(!r.affectedRows){const [exists]=await pool.execute('SELECT id FROM organizations WHERE public_id=?',[publicId]);if(!exists[0])throw new HttpError(404,'ORGANIZATION_NOT_FOUND','The organization was not found.');}return getOrganization(publicId);
}
async function createBranch(orgPublicId,input){
 const [orgs]=await pool.execute("SELECT id FROM organizations WHERE public_id=? AND organization_type='BLOOD_BANK' LIMIT 1",[orgPublicId]);if(!orgs[0])throw new HttpError(404,'BLOOD_BANK_NOT_FOUND','The blood bank organization was not found.');
 try{const [r]=await pool.execute(`INSERT INTO blood_bank_branches (public_id,organization_id,branch_code,name,address_line_1,address_line_2,city,state_or_region,postal_code,country_code,timezone,contact_email,contact_phone_e164,status) VALUES (UUID(),?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_APPROVAL')`,[orgs[0].id,input.branchCode,input.name,input.addressLine1||null,input.addressLine2||null,input.city||null,input.stateOrRegion||null,input.postalCode||null,input.countryCode||null,input.timezone,input.contactEmail||null,input.contactPhoneE164||null]);const [rows]=await pool.execute('SELECT public_id AS publicId,branch_code AS branchCode,name,status,city,state_or_region AS stateOrRegion,created_at AS createdAt FROM blood_bank_branches WHERE id=?',[r.insertId]);return rows[0];}catch(e){duplicate(e,'A branch with this code already exists in this blood bank.');}
}
async function listBranches(orgPublicId,branchPublicId){const [rows]=await pool.execute(`SELECT b.public_id AS publicId,b.branch_code AS branchCode,b.name,b.status,b.city,b.state_or_region AS stateOrRegion,b.timezone FROM blood_bank_branches b JOIN organizations o ON o.id=b.organization_id WHERE o.public_id=? AND (? IS NULL OR b.public_id=?) ORDER BY b.name`,[orgPublicId,branchPublicId||null,branchPublicId||null]);return rows;}
async function addMembership(orgPublicId,userPublicId){
 const [orgs]=await pool.execute('SELECT id FROM organizations WHERE public_id=?',[orgPublicId]);const [users]=await pool.execute('SELECT id FROM users WHERE public_id=?',[userPublicId]);if(!orgs[0]||!users[0])throw new HttpError(404,'RESOURCE_NOT_FOUND','The organization or user was not found.');
 const [existing]=await pool.execute("SELECT id FROM organization_memberships WHERE organization_id=? AND user_id=? AND membership_status IN ('INVITED','ACTIVE','SUSPENDED') LIMIT 1",[orgs[0].id,users[0].id]);if(existing[0])throw new HttpError(409,'MEMBERSHIP_ALREADY_EXISTS','The user already has a pending or active membership in this organization.');
 try{const [r]=await pool.execute("INSERT INTO organization_memberships (organization_id,user_id,membership_status) VALUES (?,?,'INVITED')",[orgs[0].id,users[0].id]);return {membershipId:r.insertId,userPublicId,status:'INVITED'};}catch(e){duplicate(e,'The user already has an active membership in this organization.');}
}
async function listMemberships(orgPublicId){const [rows]=await pool.execute(`SELECT om.id AS membershipId,u.public_id AS userPublicId,u.full_name AS fullName,u.email,u.phone_e164 AS phoneE164,u.account_status AS accountStatus,om.membership_status AS status,om.joined_at AS joinedAt,om.ended_at AS endedAt,(SELECT GROUP_CONCAT(DISTINCT r.code ORDER BY r.code SEPARATOR ', ') FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=u.id AND ura.organization_id=o.id AND ura.revoked_at IS NULL) AS roles FROM organization_memberships om JOIN organizations o ON o.id=om.organization_id JOIN users u ON u.id=om.user_id WHERE o.public_id=? ORDER BY om.created_at DESC`,[orgPublicId]);return rows;}
async function updateMembership(orgPublicId,membershipId,status){
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute(`SELECT om.user_id AS userId,om.organization_id AS organizationId FROM organization_memberships om JOIN organizations o ON o.id=om.organization_id WHERE o.public_id=? AND om.id=? FOR UPDATE`,[orgPublicId,membershipId]);
  if(!rows[0])throw new HttpError(404,'MEMBERSHIP_NOT_FOUND','The membership was not found.');
  await c.execute(`UPDATE organization_memberships SET membership_status=?,joined_at=CASE WHEN ?='ACTIVE' THEN COALESCE(joined_at,NOW(3)) ELSE joined_at END,ended_at=CASE WHEN ?='ENDED' THEN NOW(3) WHEN ?='ACTIVE' THEN NULL ELSE ended_at END WHERE id=?`,[status,status,status,status,membershipId]);
  if(status!=='ACTIVE')await c.execute('UPDATE user_role_assignments SET revoked_at=NOW(3) WHERE user_id=? AND organization_id=? AND revoked_at IS NULL',[rows[0].userId,rows[0].organizationId]);
  await c.commit();
 }catch(error){await c.rollback().catch(()=>{});if(error.code==='ER_DUP_ENTRY')throw new HttpError(409,'ACTIVE_MEMBERSHIP_EXISTS','The user already has an active membership in this organization.');throw error;}finally{c.release();}
 return {membershipId,status};
}
async function assignRole(orgPublicId,input,actorUserId){
 const [rows]=await pool.execute(`SELECT u.id AS userId,r.id AS roleId,r.code AS roleCode,r.scope_type AS scopeType,o.id AS organizationId,o.organization_type AS organizationType,b.id AS branchId FROM organizations o JOIN users u ON u.public_id=? JOIN organization_memberships m ON m.organization_id=o.id AND m.user_id=u.id AND m.membership_status='ACTIVE' JOIN roles r ON r.code=? AND r.is_active=TRUE LEFT JOIN blood_bank_branches b ON b.public_id=? AND b.organization_id=o.id AND b.status='ACTIVE' WHERE o.public_id=? LIMIT 1`,[input.userPublicId,input.roleCode,input.branchPublicId||null,orgPublicId]);
 const row=rows[0];if(!row||row.scopeType!=='ORGANIZATION'||(input.branchPublicId&&!row.branchId))throw new HttpError(422,'INVALID_ROLE_ASSIGNMENT','The user must have an active membership and the role/branch must belong to this organization.');
 const bloodBankRoles=['BLOOD_BANK_ADMIN','BLOOD_BANK_STAFF','DONOR_COORDINATOR','MEDICAL_OFFICER','LAB_TECHNICIAN','INVENTORY_MANAGER','DISPATCH_STAFF','COMPLIANCE_AUDITOR'];
 const hospitalRoles=['HOSPITAL_ADMIN','HOSPITAL_COORDINATOR','DOCTOR','HOSPITAL_STAFF','HOSPITAL_INVENTORY_STAFF','COMPLIANCE_AUDITOR'];
 if(!(row.organizationType==='BLOOD_BANK'?bloodBankRoles:hospitalRoles).includes(row.roleCode))throw new HttpError(422,'INVALID_ROLE_FOR_ORGANIZATION','The selected role is not valid for this organization type.');
 if(input.branchPublicId&&row.organizationType!=='BLOOD_BANK')throw new HttpError(422,'INVALID_BRANCH_SCOPE','Hospital role assignments cannot use blood bank branch scope.');
 const [existing]=await pool.execute('SELECT id FROM user_role_assignments WHERE user_id=? AND role_id=? AND organization_id=? AND ((branch_id IS NULL AND ? IS NULL) OR branch_id=?) AND revoked_at IS NULL LIMIT 1',[row.userId,row.roleId,row.organizationId,row.branchId||null,row.branchId||null]);if(existing[0])throw new HttpError(409,'ROLE_ASSIGNMENT_EXISTS','This active role assignment already exists.');
 try{await pool.execute('INSERT INTO user_role_assignments (user_id,role_id,organization_id,branch_id,assigned_by_user_id) VALUES (?,?,?,?,?)',[row.userId,row.roleId,row.organizationId,row.branchId||null,actorUserId]);}catch(error){if(error.code==='ER_DUP_ENTRY')throw new HttpError(409,'ROLE_ASSIGNMENT_EXISTS','This active role assignment already exists.');throw error;}return {userPublicId:input.userPublicId,roleCode:row.roleCode,branchPublicId:input.branchPublicId||null};
}
async function listRoles(){const [rows]=await pool.execute("SELECT code,name,scope_type AS scopeType,description FROM roles WHERE is_active=TRUE ORDER BY scope_type,name");return rows;}
async function createDepartment(orgPublicId,input){
 const [orgs]=await pool.execute("SELECT organization_id FROM hospitals WHERE organization_id=(SELECT id FROM organizations WHERE public_id=? AND organization_type='HOSPITAL')",[orgPublicId]);if(!orgs[0])throw new HttpError(404,'HOSPITAL_NOT_FOUND','The hospital organization was not found.');
 try{const [r]=await pool.execute('INSERT INTO hospital_departments (public_id,hospital_id,department_code,name) VALUES (UUID(),?,?,?)',[orgs[0].organization_id,input.departmentCode,input.name]);const [rows]=await pool.execute('SELECT public_id AS publicId,department_code AS departmentCode,name,status FROM hospital_departments WHERE id=?',[r.insertId]);return rows[0];}catch(e){duplicate(e,'A department with this code already exists in the hospital.');}
}
async function listDepartments(orgPublicId){const [rows]=await pool.execute(`SELECT d.public_id AS publicId,d.department_code AS departmentCode,d.name,d.status FROM hospital_departments d JOIN hospitals h ON h.organization_id=d.hospital_id JOIN organizations o ON o.id=h.organization_id WHERE o.public_id=? ORDER BY d.name`,[orgPublicId]);return rows;}

async function listPlatformOrganizations(filters={}) {
 const type=['BLOOD_BANK','HOSPITAL'].includes(filters.type)?filters.type:null;
 const status=['PENDING_APPROVAL','ACTIVE','SUSPENDED','CLOSED'].includes(filters.status)?filters.status:null;
 const search=typeof filters.search==='string'?filters.search.trim().slice(0,100):'';
 const [rows]=await pool.execute(`SELECT o.public_id AS publicId,o.organization_type AS organizationType,o.display_name AS displayName,
 o.legal_name AS legalName,o.city,o.state_or_region AS stateOrRegion,o.status,o.created_at AS createdAt,
 (SELECT COUNT(*) FROM organization_memberships m WHERE m.organization_id=o.id AND m.membership_status='ACTIVE') AS activeMembers,
 (SELECT COUNT(*) FROM blood_bank_branches b WHERE b.organization_id=o.id) AS branchCount
 FROM organizations o WHERE (? IS NULL OR o.organization_type=?) AND (? IS NULL OR o.status=?)
 AND (?='' OR o.display_name LIKE CONCAT('%',?,'%') OR o.legal_name LIKE CONCAT('%',?,'%') OR o.city LIKE CONCAT('%',?,'%'))
 ORDER BY FIELD(o.status,'PENDING_APPROVAL','ACTIVE','SUSPENDED','CLOSED'),o.display_name LIMIT 250`,
 [type,type,status,status,search,search,search,search]);
 return rows;
}
module.exports={createOrganization,getOrganization,updateOrganization,updateOrganizationStatus,updateBranchStatus,createBranch,listBranches,addMembership,listMemberships,updateMembership,assignRole,listRoles,createDepartment,listDepartments,listPlatformOrganizations};
