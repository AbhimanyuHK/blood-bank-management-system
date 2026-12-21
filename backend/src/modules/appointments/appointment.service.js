'use strict';
const { pool } = require('../../database/pool');
const { HttpError } = require('../../utils/http-error');

async function listOpenSlots(branchId, fromValue, toValue) {
  if (!/^[0-9a-f-]{36}$/i.test(branchId || '')) throw new HttpError(422,'VALIDATION_ERROR','A valid branchPublicId is required.');
  const from = fromValue ? new Date(fromValue) : new Date();
  const to = toValue ? new Date(toValue) : new Date(Date.now() + 30 * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) throw new HttpError(422,'VALIDATION_ERROR','A valid increasing date range is required.');
  const [rows] = await pool.execute(
    "SELECT s.public_id AS publicId,s.starts_at AS startsAt,s.ends_at AS endsAt," +
    "s.capacity-(SELECT COUNT(*) FROM donor_appointments a WHERE a.slot_id=s.id AND a.status IN ('PENDING','CONFIRMED','CHECKED_IN')) AS availableCapacity," +
    "b.public_id AS branchPublicId,b.name AS branchName,b.city,o.public_id AS organizationPublicId,o.display_name AS organizationName " +
    "FROM donor_appointment_slots s JOIN blood_bank_branches b ON b.id=s.branch_id JOIN organizations o ON o.id=b.organization_id " +
    "WHERE b.public_id=? AND b.status='ACTIVE' AND o.status='ACTIVE' AND s.slot_status='OPEN' AND s.starts_at>=? AND s.starts_at<? " +
    "AND (SELECT COUNT(*) FROM donor_appointments a WHERE a.slot_id=s.id AND a.status IN ('PENDING','CONFIRMED','CHECKED_IN'))<s.capacity " +
    "ORDER BY s.starts_at LIMIT 200", [branchId,from,to]);
  return rows;
}

async function createSlot(input, orgId, branchId, actorId) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [b] = await c.execute(
      "SELECT bb.id FROM blood_bank_branches bb JOIN organizations o ON o.id=bb.organization_id " +
      "WHERE o.public_id=? AND bb.public_id=? AND o.organization_type='BLOOD_BANK' AND o.status='ACTIVE' AND bb.status='ACTIVE' FOR UPDATE",
      [orgId,branchId]);
    if (!b[0]) throw new HttpError(404,'BRANCH_NOT_FOUND','An active branch was not found in this blood bank.');
    const [r] = await c.execute(
      "INSERT INTO donor_appointment_slots (public_id,branch_id,starts_at,ends_at,capacity,slot_status,created_by_user_id) VALUES (UUID(),?,?,?,?,'OPEN',?)",
      [b[0].id,new Date(input.startsAt),new Date(input.endsAt),input.capacity,actorId]);
    await c.commit();
    const [rows] = await pool.execute("SELECT public_id AS publicId,starts_at AS startsAt,ends_at AS endsAt,capacity,slot_status AS status FROM donor_appointment_slots WHERE id=?",[r.insertId]);
    return rows[0];
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function bookOwn(userId, input) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const [d] = await c.execute('SELECT id FROM donors WHERE user_id=? FOR UPDATE',[userId]);
    if (!d[0]) throw new HttpError(404,'DONOR_PROFILE_NOT_FOUND','Create a donor profile before booking.');
    const [s] = await c.execute(
      "SELECT s.id,s.branch_id AS branchId,s.starts_at AS startsAt,s.ends_at AS endsAt,s.capacity,s.slot_status,b.status AS branchStatus,o.status AS orgStatus " +
      "FROM donor_appointment_slots s JOIN blood_bank_branches b ON b.id=s.branch_id JOIN organizations o ON o.id=b.organization_id WHERE s.public_id=? FOR UPDATE",
      [input.slotPublicId]);
    const slot=s[0];
    if (!slot || slot.slot_status!=='OPEN' || slot.branchStatus!=='ACTIVE' || slot.orgStatus!=='ACTIVE' || new Date(slot.startsAt)<=new Date()) {
      throw new HttpError(409,'APPOINTMENT_SLOT_UNAVAILABLE','The selected slot is unavailable.');
    }
    const [overlap] = await c.execute(
      "SELECT id FROM donor_appointments WHERE donor_id=? AND status IN ('PENDING','CONFIRMED','CHECKED_IN') AND appointment_start_at<? AND appointment_end_at>? LIMIT 1 FOR UPDATE",
      [d[0].id,slot.endsAt,slot.startsAt]);
    if (overlap[0]) throw new HttpError(409,'DONOR_APPOINTMENT_OVERLAP','You already have an active appointment during this time.');
    const [count] = await c.execute("SELECT COUNT(*) AS total FROM donor_appointments WHERE slot_id=? AND status IN ('PENDING','CONFIRMED','CHECKED_IN')",[slot.id]);
    if (Number(count[0].total)>=Number(slot.capacity)) throw new HttpError(409,'APPOINTMENT_SLOT_FULL','The selected slot is full.');
    const [r] = await c.execute(
      "INSERT INTO donor_appointments (public_id,donor_id,branch_id,slot_id,appointment_start_at,appointment_end_at,status,notes) VALUES (UUID(),?,?,?,?,?,'PENDING',?)",
      [d[0].id,slot.branchId,slot.id,slot.startsAt,slot.endsAt,input.notes||null]);
    await c.commit();
    return getOwnById(r.insertId,userId);
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function getOwnById(id,userId) {
  const [rows] = await pool.execute(
    "SELECT a.public_id AS publicId,b.public_id AS branchPublicId,b.name AS branchName,s.public_id AS slotPublicId," +
    "a.appointment_start_at AS appointmentStartAt,a.appointment_end_at AS appointmentEndAt,a.status,a.cancellation_reason AS cancellationReason,a.notes " +
    "FROM donor_appointments a JOIN donors d ON d.id=a.donor_id JOIN blood_bank_branches b ON b.id=a.branch_id JOIN donor_appointment_slots s ON s.id=a.slot_id " +
    "WHERE a.id=? AND d.user_id=?",[id,userId]);
  return rows[0] || null;
}

async function listOwn(userId) {
  const [rows] = await pool.execute(
    "SELECT a.public_id AS publicId,b.public_id AS branchPublicId,b.name AS branchName,s.public_id AS slotPublicId," +
    "a.appointment_start_at AS appointmentStartAt,a.appointment_end_at AS appointmentEndAt,a.status,a.cancellation_reason AS cancellationReason,a.notes " +
    "FROM donor_appointments a JOIN donors d ON d.id=a.donor_id JOIN blood_bank_branches b ON b.id=a.branch_id JOIN donor_appointment_slots s ON s.id=a.slot_id " +
    "WHERE d.user_id=? ORDER BY a.appointment_start_at DESC LIMIT 100",[userId]);
  return rows;
}

async function cancelOwn(userId, publicId, reason) {
  const c=await pool.getConnection();
  try {
    await c.beginTransaction();
    const [rows]=await c.execute(
      "SELECT a.id,a.status,a.appointment_start_at AS startsAt FROM donor_appointments a JOIN donors d ON d.id=a.donor_id WHERE a.public_id=? AND d.user_id=? FOR UPDATE",
      [publicId,userId]);
    const a=rows[0];
    if (!a) throw new HttpError(404,'APPOINTMENT_NOT_FOUND','Appointment not found.');
    if (!['PENDING','CONFIRMED'].includes(a.status) || new Date(a.startsAt)<=new Date()) throw new HttpError(409,'APPOINTMENT_CANNOT_BE_CANCELLED','This appointment can no longer be cancelled by the donor.');
    await c.execute("UPDATE donor_appointments SET status='CANCELLED',cancellation_reason=? WHERE id=?",[reason||'Cancelled by donor',a.id]);
    await c.commit();
    return getOwnById(a.id,userId);
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function listScoped(orgId,branchId,status) {
  const [rows]=await pool.execute(
    "SELECT a.public_id AS publicId,d.public_id AS donorPublicId,u.full_name AS donorName,b.public_id AS branchPublicId," +
    "a.appointment_start_at AS appointmentStartAt,a.appointment_end_at AS appointmentEndAt,a.status,a.cancellation_reason AS cancellationReason " +
    "FROM donor_appointments a JOIN donors d ON d.id=a.donor_id JOIN users u ON u.id=d.user_id JOIN blood_bank_branches b ON b.id=a.branch_id " +
    "JOIN organizations o ON o.id=b.organization_id WHERE o.public_id=? AND b.public_id=? AND (? IS NULL OR a.status=?) ORDER BY a.appointment_start_at LIMIT 200",
    [orgId,branchId,status||null,status||null]);
  return rows;
}

async function updateStatus(publicId,orgId,branchId,actorId,input) {
  const c=await pool.getConnection();
  try {
    await c.beginTransaction();
    const [rows]=await c.execute(
      "SELECT a.id,a.status FROM donor_appointments a JOIN blood_bank_branches b ON b.id=a.branch_id JOIN organizations o ON o.id=b.organization_id " +
      "WHERE a.public_id=? AND o.public_id=? AND b.public_id=? FOR UPDATE",[publicId,orgId,branchId]);
    const a=rows[0];
    if (!a) throw new HttpError(404,'APPOINTMENT_NOT_FOUND','Appointment not found in selected branch.');
    const transitions={PENDING:['CONFIRMED','REJECTED','CANCELLED'],CONFIRMED:['CHECKED_IN','CANCELLED','NO_SHOW']};
    if (!(transitions[a.status]||[]).includes(input.status)) throw new HttpError(409,'INVALID_APPOINTMENT_TRANSITION','The requested appointment transition is not allowed.');
    await c.execute('UPDATE donor_appointments SET status=?,cancellation_reason=?,coordinator_user_id=? WHERE id=?',[input.status,input.reason||null,actorId,a.id]);
    await c.commit();
    return {publicId,status:input.status};
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function updateSlotStatus(publicId,orgId,branchId,status) {
  const c=await pool.getConnection();
  try {
    await c.beginTransaction();
    const [slots]=await c.execute(
      "SELECT s.id FROM donor_appointment_slots s JOIN blood_bank_branches b ON b.id=s.branch_id JOIN organizations o ON o.id=b.organization_id " +
      "WHERE s.public_id=? AND o.public_id=? AND b.public_id=? FOR UPDATE",[publicId,orgId,branchId]);
    if (!slots[0]) throw new HttpError(404,'APPOINTMENT_SLOT_NOT_FOUND','Slot not found in selected branch.');
    if (status==='CANCELLED') {
      const [active]=await c.execute("SELECT id FROM donor_appointments WHERE slot_id=? AND status IN ('PENDING','CONFIRMED','CHECKED_IN') LIMIT 1 FOR UPDATE",[slots[0].id]);
      if (active[0]) throw new HttpError(409,'SLOT_HAS_ACTIVE_APPOINTMENTS','A slot with active appointments cannot be cancelled; close it instead.');
    }
    await c.execute('UPDATE donor_appointment_slots SET slot_status=? WHERE id=?',[status,slots[0].id]);
    await c.commit();
    return {publicId,status};
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function recordAssessment(appointmentPublicId,orgId,branchId,actorId,input) {
  const c=await pool.getConnection();
  try {
    await c.beginTransaction();
    const [rows]=await c.execute(
      "SELECT a.id AS appointmentId,d.id AS donorId FROM donor_appointments a JOIN donors d ON d.id=a.donor_id " +
      "JOIN blood_bank_branches b ON b.id=a.branch_id JOIN organizations o ON o.id=b.organization_id " +
      "WHERE a.public_id=? AND o.public_id=? AND b.public_id=? AND a.status='CHECKED_IN' AND o.status='ACTIVE' AND b.status='ACTIVE' FOR UPDATE",
      [appointmentPublicId,orgId,branchId]);
    if (!rows[0]) throw new HttpError(404,'CHECKED_IN_APPOINTMENT_NOT_FOUND','A checked-in appointment was not found in this branch.');
    const [r]=await c.execute(
      "INSERT INTO donor_assessments (donor_id,appointment_id,assessed_by_user_id,assessment_at,outcome,protocol_version,reason_code,notes) VALUES (?,?,?,NOW(3),?,?,?,?)",
      [rows[0].donorId,rows[0].appointmentId,actorId,input.outcome,input.protocolVersion,input.reasonCode||null,input.notes||null]);
    await c.commit();
    const [result]=await pool.execute("SELECT id AS assessmentId,outcome,protocol_version AS protocolVersion,reason_code AS reasonCode,assessment_at AS assessmentAt FROM donor_assessments WHERE id=?",[r.insertId]);
    return result[0];
  } catch(e) { await c.rollback().catch(()=>{}); throw e; } finally { c.release(); }
}

async function listActiveBranches(cityValue) {
  const city = typeof cityValue === 'string' && cityValue.trim() ? cityValue.trim().slice(0, 100) : null;
  const [rows] = await pool.execute(
    "SELECT b.public_id AS branchPublicId,b.name AS branchName,b.city,b.state_or_region AS stateOrRegion,b.postal_code AS postalCode," +
    "o.public_id AS organizationPublicId,o.display_name AS organizationName,b.timezone " +
    "FROM blood_bank_branches b JOIN organizations o ON o.id=b.organization_id " +
    "WHERE b.status='ACTIVE' AND o.status='ACTIVE' AND o.organization_type='BLOOD_BANK' " +
    "AND (? IS NULL OR LOWER(b.city)=LOWER(?)) ORDER BY b.city,o.display_name,b.name LIMIT 250",
    [city, city]);
  return rows;
}

module.exports={listActiveBranches,listOpenSlots,createSlot,bookOwn,listOwn,cancelOwn,listScoped,updateStatus,updateSlotStatus,recordAssessment};
