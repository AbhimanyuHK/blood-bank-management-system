'use strict';
const {pool}=require('../../database/pool');
const {HttpError}=require('../../utils/http-error');
async function collect(input,orgId,branchId,actorId){
 const collectedAt=input.collectedAt?new Date(input.collectedAt):new Date();
 if(Number.isNaN(collectedAt.getTime())||collectedAt.getTime()>Date.now()+300000)throw new HttpError(422,'INVALID_COLLECTION_TIME','Collection time is invalid or in the future.');
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  const [rows]=await c.execute(
   "SELECT d.id AS donorId,d.donor_status AS donorStatus,a.id AS appointmentId,a.status AS appointmentStatus,a.appointment_start_at AS startsAt,o.id AS organizationId,b.id AS branchId " +
   "FROM donors d JOIN donor_appointments a ON a.donor_id=d.id JOIN blood_bank_branches b ON b.id=a.branch_id JOIN organizations o ON o.id=b.organization_id " +
   "WHERE d.public_id=? AND a.public_id=? AND o.public_id=? AND b.public_id=? AND o.organization_type='BLOOD_BANK' AND o.status='ACTIVE' AND b.status='ACTIVE' FOR UPDATE",
   [input.donorPublicId,input.appointmentPublicId,orgId,branchId]);
  const x=rows[0];
  if(!x)throw new HttpError(404,'DONOR_APPOINTMENT_NOT_FOUND','Donor and appointment were not found in this active branch.');
  if(x.appointmentStatus!=='CHECKED_IN')throw new HttpError(409,'APPOINTMENT_NOT_CHECKED_IN','Appointment must be checked in before collection.');
  if(['INACTIVE','DEFERRED','SUSPENDED'].includes(x.donorStatus))throw new HttpError(409,'DONOR_NOT_AVAILABLE','Donor is not in a state that permits collection.');
  if(collectedAt.getTime()<new Date(x.startsAt).getTime()-3600000)throw new HttpError(422,'INVALID_COLLECTION_TIME','Collection time is inconsistent with appointment.');
  const [assessments]=await c.execute("SELECT outcome FROM donor_assessments WHERE donor_id=? AND appointment_id=? ORDER BY assessment_at DESC,id DESC LIMIT 1 FOR UPDATE",[x.donorId,x.appointmentId]);
  if(!assessments[0]||assessments[0].outcome!=='ELIGIBLE')throw new HttpError(409,'ELIGIBILITY_ASSESSMENT_REQUIRED','The latest assessment for this appointment must be ELIGIBLE.');
  const [dn]=await c.execute(
   "INSERT INTO donations (public_id,organization_id,branch_id,donor_id,appointment_id,donation_code,donation_type,collected_at,collection_status,collected_by_user_id,notes) VALUES (UUID(),?,?,?,?,?,?,?,'COLLECTED',?,?)",
   [x.organizationId,x.branchId,x.donorId,x.appointmentId,input.donationCode,input.donationType||'WHOLE_BLOOD',collectedAt,actorId,input.notes||null]);
  await c.execute("INSERT INTO collected_units (public_id,donation_id,unit_code,collected_volume_ml,anticoagulant_code,status) VALUES (UUID(),?,?,?,?,'QUARANTINED')",[dn.insertId,input.unitCode,input.collectedVolumeMl||null,input.anticoagulantCode||null]);
  const [updated]=await c.execute("UPDATE donor_appointments SET status='COMPLETED',coordinator_user_id=? WHERE id=? AND status='CHECKED_IN'",[actorId,x.appointmentId]);
  if(updated.affectedRows!==1)throw new HttpError(409,'APPOINTMENT_STATE_CHANGED','Appointment state changed; collection was not completed.');
  await c.commit();
  const [result]=await pool.execute("SELECT dn.public_id AS publicId,dn.donation_code AS donationCode,dn.collected_at AS collectedAt,cu.public_id AS unitPublicId,cu.unit_code AS unitCode,cu.status AS unitStatus FROM donations dn JOIN collected_units cu ON cu.donation_id=dn.id WHERE dn.id=?",[dn.insertId]);
  return result[0];
 }catch(e){await c.rollback().catch(()=>{});if(e.code==='ER_DUP_ENTRY')throw new HttpError(409,'DONATION_OR_UNIT_CODE_EXISTS','Donation or unit code already exists.');throw e;}finally{c.release();}
}
async function listOwn(userId){
 const [rows]=await pool.execute("SELECT dn.public_id AS publicId,dn.donation_code AS donationCode,dn.collected_at AS collectedAt,dn.collection_status AS collectionStatus FROM donations dn JOIN donors d ON d.id=dn.donor_id WHERE d.user_id=? AND dn.collection_status='COLLECTED' ORDER BY dn.collected_at DESC LIMIT 200",[userId]);
 return rows;
}
async function listScoped(orgId,branchId){
 const [rows]=await pool.execute("SELECT dn.public_id AS publicId,dn.donation_code AS donationCode,dn.collected_at AS collectedAt,dn.collection_status AS collectionStatus,d.public_id AS donorPublicId,cu.unit_code AS unitCode,cu.status AS unitStatus FROM donations dn JOIN donors d ON d.id=dn.donor_id JOIN blood_bank_branches b ON b.id=dn.branch_id JOIN organizations o ON o.id=dn.organization_id LEFT JOIN collected_units cu ON cu.donation_id=dn.id WHERE o.public_id=? AND b.public_id=? ORDER BY dn.collected_at DESC LIMIT 200",[orgId,branchId]);
 return rows;
}
module.exports={collect,listScoped,listOwn};
