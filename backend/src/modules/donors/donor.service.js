'use strict';
const {pool}=require('../../database/pool');
const {HttpError}=require('../../utils/http-error');
async function createOwn(userId,input){
 const [existing]=await pool.execute('SELECT id FROM donors WHERE user_id=? LIMIT 1',[userId]);
 if(existing[0])throw new HttpError(409,'DONOR_PROFILE_EXISTS','A donor profile already exists for this account.');
 try{await pool.execute(`INSERT INTO donors (public_id,user_id,date_of_birth,sex_or_gender,blood_group,blood_group_source,donor_status,preferred_contact_method)
 VALUES (UUID(),?,?,?,?,?,'POTENTIAL',?)`,[userId,input.dateOfBirth||null,input.sexOrGender||null,input.bloodGroup||null,input.bloodGroup?'SELF_REPORTED':'UNKNOWN',input.preferredContactMethod]);}catch(error){if(error.code==='ER_DUP_ENTRY')throw new HttpError(409,'DONOR_PROFILE_EXISTS','A donor profile already exists for this account.');throw error;}
 return getOwn(userId);
}
async function getOwn(userId){
 const [rows]=await pool.execute(`SELECT public_id AS publicId,date_of_birth AS dateOfBirth,sex_or_gender AS sexOrGender,blood_group AS bloodGroup,blood_group_source AS bloodGroupSource,donor_status AS donorStatus,preferred_contact_method AS preferredContactMethod,created_at AS createdAt,updated_at AS updatedAt FROM donors WHERE user_id=? LIMIT 1`,[userId]);
 if(!rows[0])throw new HttpError(404,'DONOR_PROFILE_NOT_FOUND','A donor profile was not found for this account.');
 return rows[0];
}
async function updateOwn(userId,input){
 const connection=await pool.getConnection();
 try{
  await connection.beginTransaction();
  const [rows]=await connection.execute('SELECT id,blood_group_source AS bloodGroupSource FROM donors WHERE user_id=? FOR UPDATE',[userId]);
  if(!rows[0])throw new HttpError(404,'DONOR_PROFILE_NOT_FOUND','A donor profile was not found for this account.');
  const sets=[],values=[];
  const cols={dateOfBirth:'date_of_birth',sexOrGender:'sex_or_gender',preferredContactMethod:'preferred_contact_method'};
  for(const [key,column] of Object.entries(cols)){if(Object.prototype.hasOwnProperty.call(input,key)){sets.push(column+'=?');values.push(input[key]??null);}}
  if(Object.prototype.hasOwnProperty.call(input,'bloodGroup')){
   if(rows[0].bloodGroupSource==='VERIFIED')throw new HttpError(409,'VERIFIED_BLOOD_GROUP_LOCKED','Your blood group has been verified and can only be changed by an authorized blood-bank professional.');
   sets.push('blood_group=?','blood_group_source=?');
   values.push(input.bloodGroup||null,input.bloodGroup?'SELF_REPORTED':'UNKNOWN');
  }
  if(sets.length){values.push(userId);await connection.execute('UPDATE donors SET '+sets.join(', ')+' WHERE user_id=?',values);}
  await connection.commit();
 }catch(error){await connection.rollback().catch(()=>{});throw error;}finally{connection.release();}
 return getOwn(userId);
}
async function getScoped(publicId,organizationPublicId,branchPublicId){
 const [rows]=await pool.execute(`SELECT d.public_id AS publicId,u.public_id AS userPublicId,d.blood_group AS bloodGroup,d.blood_group_source AS bloodGroupSource,d.donor_status AS donorStatus,d.created_at AS createdAt
 FROM donors d JOIN users u ON u.id=d.user_id WHERE d.public_id=? AND (
  EXISTS (SELECT 1 FROM donations dn JOIN organizations o ON o.id=dn.organization_id JOIN blood_bank_branches b ON b.id=dn.branch_id WHERE dn.donor_id=d.id AND o.public_id=? AND (? IS NULL OR b.public_id=?))
  OR EXISTS (SELECT 1 FROM donor_appointments da JOIN blood_bank_branches b ON b.id=da.branch_id JOIN organizations o ON o.id=b.organization_id WHERE da.donor_id=d.id AND da.status IN ('CONFIRMED','CHECKED_IN','COMPLETED') AND o.public_id=? AND (? IS NULL OR b.public_id=?))
 ) LIMIT 1`,[publicId,organizationPublicId,branchPublicId||null,branchPublicId||null,organizationPublicId,branchPublicId||null,branchPublicId||null]);
 if(!rows[0])throw new HttpError(404,'DONOR_NOT_FOUND','The donor was not found.');
 return rows[0];
}
module.exports={createOwn,getOwn,updateOwn,getScoped};
