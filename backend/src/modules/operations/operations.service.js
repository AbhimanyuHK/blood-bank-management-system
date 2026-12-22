'use strict';

const { pool } = require('../../database/pool');
const { HttpError } = require('../../utils/http-error');
const { env } = require('../../config/env');

async function tx(work) {
  const c = await pool.getConnection();
  try { await c.beginTransaction(); const value = await work(c); await c.commit(); return value; }
  catch (e) { await c.rollback().catch(() => {}); throw e; }
  finally { c.release(); }
}
const notFound = (code, message) => new HttpError(404, code, message);

async function createRequest(userId, input, requestingOrgPublicId = null, apiClientId = null) {
  return tx(async c => {
    let requestingOrgId = null;
    let fulfillingOrgId = null;
    let fulfillingBranchId = null;
    if (input.channel === 'HOSPITAL') {
      if (!requestingOrgPublicId) throw new HttpError(422,'ORGANIZATION_CONTEXT_REQUIRED','Select your hospital organization.');
      const [org] = await c.execute("SELECT o.id FROM organizations o JOIN hospitals h ON h.organization_id=o.id WHERE o.public_id=? AND o.status='ACTIVE'",[requestingOrgPublicId]);
      if (!org[0]) throw notFound('HOSPITAL_NOT_FOUND','An active hospital organization was not found.');
      requestingOrgId = org[0].id;
    }
    if(input.fulfillingBranchPublicId) {
      const [branch]=await c.execute("SELECT o.id AS organizationId,b.id AS branchId FROM organizations o JOIN blood_banks bb ON bb.organization_id=o.id JOIN blood_bank_branches b ON b.organization_id=o.id WHERE b.public_id=? AND o.status='ACTIVE' AND b.status='ACTIVE'",[input.fulfillingBranchPublicId]);
      if(!branch[0]) throw notFound('FULFILLING_BRANCH_NOT_FOUND','The selected active blood-bank branch was not found.');
      fulfillingOrgId=branch[0].organizationId;
      fulfillingBranchId=branch[0].branchId;
    }
    const [r] = await c.execute(
      "INSERT INTO blood_requests (public_id,request_number,request_channel,requester_user_id,requesting_organization_id,fulfilling_organization_id,fulfilling_branch_id,patient_reference,urgency,clinical_context,requested_at,required_by,status,submitted_via) VALUES (UUID(),CONCAT('BBR-',DATE_FORMAT(UTC_TIMESTAMP(3),'%Y%m%d%H%i%s'),'-',UPPER(SUBSTRING(REPLACE(UUID(),'-',''),1,8))),?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?,'SUBMITTED',?)",
      [input.channel,userId,requestingOrgId,fulfillingOrgId,fulfillingBranchId,input.patientReference||null,input.urgency,input.clinicalContext||null,input.requiredBy?new Date(input.requiredBy):null,apiClientId?'API':'PORTAL']
    );
    for (const item of input.items) {
      await c.execute(
        "INSERT INTO blood_request_items (public_id,blood_request_id,component_type_code,blood_group,rh_type,requested_units,required_by,special_requirements,status) VALUES (UUID(),?,?,?,?,?,?,?,'PENDING')",
        [r.insertId,item.componentTypeCode,item.bloodGroup||null,item.rhType||null,item.requestedUnits,item.requiredBy?new Date(item.requiredBy):null,item.specialRequirements||null]
      );
    }
    await c.execute("INSERT INTO request_status_history (blood_request_id,from_status,to_status,changed_by_user_id,changed_by_api_client_id,reason) VALUES (?,NULL,'SUBMITTED',?,?,?)",[r.insertId,apiClientId?null:userId,apiClientId,apiClientId?'Submitted through ERP/HIS API client':'Submitted through portal']);
    const [rows] = await c.execute("SELECT public_id AS publicId,request_number AS requestNumber,request_channel AS channel,urgency,status,requested_at AS requestedAt FROM blood_requests WHERE id=?",[r.insertId]);
    return rows[0];
  });
}
async function listOwnRequests(userId) {
  const [rows] = await pool.execute("SELECT public_id AS publicId,request_number AS requestNumber,request_channel AS channel,urgency,status,requested_at AS requestedAt,required_by AS requiredBy FROM blood_requests WHERE requester_user_id=? ORDER BY requested_at DESC LIMIT 100",[userId]);
  return rows;
}
async function listHospitalRequests(orgPublicId) {
 const [rows]=await pool.execute("SELECT r.public_id AS publicId,r.request_number AS requestNumber,r.urgency,r.status,r.requested_at AS requestedAt,r.required_by AS requiredBy,o.display_name AS fulfillingBloodBank,dp.public_id AS dispatchPublicId,dp.status AS dispatchStatus FROM blood_requests r JOIN organizations h ON h.id=r.requesting_organization_id LEFT JOIN organizations o ON o.id=r.fulfilling_organization_id LEFT JOIN (SELECT bi.blood_request_id,MAX(d.id) AS dispatch_id FROM blood_issues bi JOIN dispatches d ON d.blood_issue_id=bi.id GROUP BY bi.blood_request_id) latest ON latest.blood_request_id=r.id LEFT JOIN dispatches dp ON dp.id=latest.dispatch_id WHERE h.public_id=? ORDER BY r.requested_at DESC LIMIT 100",[orgPublicId]);return rows;
}
async function getRequestItems(requestPublicId, orgId, branchId) {
  const [rows] = await pool.execute(
    "SELECT r.public_id AS requestPublicId,r.request_number AS requestNumber,r.request_channel AS channel,r.urgency,r.status,r.patient_reference AS patientReference,r.clinical_context AS clinicalContext,r.requested_at AS requestedAt,i.public_id AS itemPublicId,i.component_type_code AS componentTypeCode,i.blood_group AS bloodGroup,i.rh_type AS rhType,i.requested_units AS requestedUnits,i.fulfilled_units AS fulfilledUnits,i.status AS itemStatus FROM blood_requests r JOIN blood_request_items i ON i.blood_request_id=r.id WHERE r.public_id=? AND r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=? ) ORDER BY i.id",
    [requestPublicId,orgId,branchId]);
  if (!rows.length) throw notFound('REQUEST_NOT_FOUND','Request not found in this branch queue.');
  return rows;
}
async function listUnassignedRequests() {
 const [rows]=await pool.execute("SELECT r.public_id AS publicId,r.request_number AS requestNumber,r.urgency,r.requested_at AS requestedAt,r.required_by AS requiredBy,COUNT(i.id) AS itemCount FROM blood_requests r LEFT JOIN blood_request_items i ON i.blood_request_id=r.id WHERE r.request_channel='PUBLIC' AND r.fulfilling_organization_id IS NULL AND r.status='SUBMITTED' GROUP BY r.id ORDER BY FIELD(r.urgency,'EMERGENCY','URGENT','ROUTINE'),r.requested_at LIMIT 100");
 return rows;
}
async function listRequestQueue(orgId, branchId, status) {
  const [rows] = await pool.execute(
    "SELECT r.public_id AS publicId,r.request_number AS requestNumber,r.request_channel AS channel,r.urgency,r.status,r.requested_at AS requestedAt,r.required_by AS requiredBy,COUNT(i.id) AS itemCount FROM blood_requests r LEFT JOIN blood_request_items i ON i.blood_request_id=r.id WHERE r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) AND (? IS NULL OR r.status=?) GROUP BY r.id ORDER BY FIELD(r.urgency,'EMERGENCY','URGENT','ROUTINE'),r.requested_at LIMIT 200",
    [orgId,branchId,status||null,status||null]);
  return rows;
}
async function reviewAllocation(publicId,itemPublicId,orgId,branchId,actorId,input) {
  return tx(async c => {
    const [rows] = await c.execute(
      "SELECT r.id AS requestId,r.status,i.id AS itemId FROM blood_requests r JOIN blood_request_items i ON i.blood_request_id=r.id WHERE r.public_id=? AND i.public_id=? AND r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",
      [publicId,itemPublicId,orgId,branchId]
    );
    if (!rows[0]) throw notFound('REQUEST_ITEM_NOT_FOUND','Request item not found in this branch.');
    if (!['APPROVED','PARTIALLY_FULFILLED'].includes(rows[0].status)) throw new HttpError(409,'REQUEST_NOT_APPROVED','The request must be operationally approved before clinical allocation review.');
    await c.execute(
      "INSERT INTO request_reviews (blood_request_id,request_item_id,review_type,decision,reviewed_by_user_id,reviewed_at,notes,policy_version) VALUES (?,?,'CLINICAL_ALLOCATION',?,?,UTC_TIMESTAMP(3),?,?)",
      [rows[0].requestId,rows[0].itemId,input.decision,actorId,input.notes||null,input.policyVersion]
    );
    return {requestPublicId:publicId,requestItemPublicId:itemPublicId,decision:input.decision,policyVersion:input.policyVersion};
  });
}
async function reviewAllocationDemo(publicId,itemPublicId,orgId,branchId,actorId,input) {
  if(!env.demoSuperUserMode) throw new HttpError(403,'DEMO_ALLOCATION_DISABLED','Demo allocation review is available only in Demo Super User mode.');
  return tx(async c=>{
    const [rows]=await c.execute("SELECT r.id AS requestId,r.status,i.id AS itemId FROM blood_requests r JOIN blood_request_items i ON i.blood_request_id=r.id WHERE r.public_id=? AND i.public_id=? AND r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,itemPublicId,orgId,branchId]);
    if(!rows[0]) throw notFound('REQUEST_ITEM_NOT_FOUND','Request item not found in this branch.');
    if(!['APPROVED','PARTIALLY_FULFILLED'].includes(rows[0].status)) throw new HttpError(409,'REQUEST_NOT_APPROVED','The request must be operationally approved before demo allocation review.');
    if(input.decision!=='APPROVE') throw new HttpError(422,'DEMO_ALLOCATION_APPROVAL_ONLY','Demo reservation workflow records approval only; reject or hold the request through operational review.');
    const [roles]=await c.execute("SELECT 1 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND r.code='BLOOD_BANK_SUPER_USER' AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) LIMIT 1",[actorId,orgId,branchId]);
    if(!roles[0]) throw new HttpError(403,'DEMO_SUPER_USER_REQUIRED','Only the scoped Blood Bank Super User can record demo allocation review.');
    await c.execute("INSERT INTO request_reviews (blood_request_id,request_item_id,review_type,decision,reviewed_by_user_id,reviewed_at,notes,policy_version) VALUES (?,?,'DEMO_ALLOCATION',?, ?,UTC_TIMESTAMP(3),?,?)",[rows[0].requestId,rows[0].itemId,'APPROVE',actorId,input.notes||null,input.policyVersion]);
    await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'REQUEST_DEMO_ALLOCATION_REVIEWED','BLOOD_REQUEST_ITEM',?,'SUCCESS',JSON_OBJECT('reviewType','DEMO_ALLOCATION','decision','APPROVE','policyVersion',?))",[actorId,orgId,itemPublicId,input.policyVersion]);
    return {requestPublicId:publicId,requestItemPublicId:itemPublicId,decision:'APPROVE',reviewType:'DEMO_ALLOCATION',policyVersion:input.policyVersion,clinicalAuthorization:false};
  });
}
async function assignRequest(publicId, orgId, branchId, actorId, input) {
  return tx(async c => {
    const [rows] = await c.execute("SELECT id,status FROM blood_requests WHERE public_id=? AND fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
    const req=rows[0]; if(!req) throw notFound('REQUEST_NOT_FOUND','Request not found in this branch.');
    const map={APPROVE:'APPROVED',REJECT:'REJECTED',HOLD:'ON_HOLD',REQUEST_INFORMATION:'UNDER_REVIEW'};
    const next=map[input.decision]; if(!next) throw new HttpError(422,'INVALID_DECISION','Unsupported review decision.');
    if(!['SUBMITTED','UNDER_REVIEW','ON_HOLD'].includes(req.status)) throw new HttpError(409,'REQUEST_NOT_REVIEWABLE','This request is not awaiting review.');
    await c.execute("INSERT INTO request_reviews (blood_request_id,review_type,decision,reviewed_by_user_id,reviewed_at,notes,policy_version) VALUES (?,'OPERATIONAL',?, ?,UTC_TIMESTAMP(3),?,?)",[req.id,input.decision,actorId,input.notes||null,input.policyVersion||null]);
    await c.execute("UPDATE blood_requests SET status=? WHERE id=?",[next,req.id]);
    await c.execute("INSERT INTO request_status_history (blood_request_id,from_status,to_status,changed_by_user_id,reason) VALUES (?,?,?,?,?)",[req.id,req.status,next,actorId,input.notes||input.decision]);
    return {publicId,status:next};
  });
}
async function reserveComponent(orgId, branchId, actorId, input) {
  return tx(async c => {
    const [items] = await c.execute(
      "SELECT i.id,i.blood_request_id,i.component_type_code,i.blood_group,i.status,i.requested_units,r.status AS requestStatus FROM blood_request_items i JOIN blood_requests r ON r.id=i.blood_request_id WHERE i.public_id=? AND r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",
      [input.requestItemPublicId,orgId,branchId]);
    const item=items[0]; if(!item) throw notFound('REQUEST_ITEM_NOT_FOUND','Request item not found in this branch.');
    if(item.requestStatus!=='APPROVED' && item.requestStatus!=='PARTIALLY_FULFILLED') throw new HttpError(409,'REQUEST_NOT_APPROVED','Only an approved request can be reserved.');
    if(!['PENDING','APPROVED','PARTIALLY_FULFILLED'].includes(item.status)) throw new HttpError(409,'REQUEST_ITEM_NOT_OPEN','This request item is not open for allocation.');
    const [reviews]=await c.execute("SELECT review_type AS reviewType,decision,policy_version AS policyVersion FROM request_reviews WHERE request_item_id=? AND review_type IN ('CLINICAL_ALLOCATION','DEMO_ALLOCATION') ORDER BY reviewed_at DESC,id DESC LIMIT 1 FOR UPDATE",[item.id]);
    const allocationReview=reviews[0];
    if(!allocationReview || allocationReview.decision!=='APPROVE' || !allocationReview.policyVersion) throw new HttpError(409,'ALLOCATION_REVIEW_REQUIRED','A qualified clinical allocation review, or an explicitly demo-only allocation review in Demo Super User mode, is required before reservation.');
    if(allocationReview.reviewType==='DEMO_ALLOCATION' && !env.demoSuperUserMode) throw new HttpError(409,'DEMO_ALLOCATION_NOT_CLINICAL','A demo allocation review cannot authorize clinical reservation.');

    const [reservedCount] = await c.execute("SELECT COUNT(*) AS total FROM stock_reservations WHERE request_item_id=? AND status IN ('ACTIVE','CONSUMED')",[item.id]);
    if(Number(reservedCount[0].total)>=Number(item.requested_units)) throw new HttpError(409,'REQUEST_ITEM_ALREADY_ALLOCATED','The requested number of units is already reserved or issued.');
    const [components] = await c.execute(
      "SELECT id,component_type_code,blood_group,status,expires_at,storage_location_id,(SELECT decision_mode FROM component_release_decisions rd WHERE rd.component_id=components.id ORDER BY rd.id DESC LIMIT 1) AS releaseMode FROM components WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",
      [input.componentPublicId,orgId,branchId]);
    const component=components[0]; if(!component) throw notFound('COMPONENT_NOT_FOUND','Component not found in this branch.');
    if(component.status!=='RELEASED' || (component.expires_at && new Date(component.expires_at)<=new Date())) throw new HttpError(409,'COMPONENT_NOT_AVAILABLE','Only unexpired, released components can be reserved.');
    if(component.releaseMode==='DEMO' && !env.demoSuperUserMode) throw new HttpError(409,'DEMO_RELEASE_NOT_CLINICAL','A component released in Demo Super User mode cannot be reserved outside the demo environment.');
    if(allocationReview.reviewType==='DEMO_ALLOCATION' && component.releaseMode!=='DEMO') throw new HttpError(409,'DEMO_ALLOCATION_REQUIRES_DEMO_STOCK','A demo allocation review can reserve only a component explicitly released in Demo Super User mode.');
    if(component.component_type_code!==item.component_type_code || (item.blood_group && component.blood_group!==item.blood_group)) throw new HttpError(409,'COMPONENT_REQUEST_MISMATCH','The selected component does not exactly match the requested component type and declared blood group. This check is not a clinical compatibility determination.');
    if(!component.storage_location_id) throw new HttpError(409,'COMPONENT_NOT_STORED','Put the component into an active inventory location before reserving it.');
    const [active] = await c.execute("SELECT id FROM stock_reservations WHERE component_id=? AND status='ACTIVE' FOR UPDATE",[component.id]);
    if(active[0]) throw new HttpError(409,'COMPONENT_ALREADY_RESERVED','This component already has an active reservation.');
    const [r] = await c.execute("INSERT INTO stock_reservations (public_id,request_item_id,component_id,status,reserved_at,expires_at,created_by_user_id) VALUES (UUID(),?,?,'ACTIVE',UTC_TIMESTAMP(3),?,?)",[item.id,component.id,input.expiresAt?new Date(input.expiresAt):null,actorId]);
    await c.execute("UPDATE components SET status='RESERVED' WHERE id=?",[component.id]);
    // A reservation is not fulfilment; fulfilled units are updated only after issue.
    await c.execute("INSERT INTO inventory_movements (public_id,component_id,organization_id,branch_id,to_location_id,movement_type,reference_type,reference_id,performed_by_user_id,occurred_at,reason) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),(SELECT id FROM blood_bank_branches WHERE public_id=?),?,'RESERVATION','STOCK_RESERVATION',?, ?,UTC_TIMESTAMP(3),'Reserved for approved request')",[component.id,orgId,branchId,component.storage_location_id,r.insertId,actorId]);
    return {reservationPublicId:(await c.execute("SELECT public_id FROM stock_reservations WHERE id=?",[r.insertId]))[0][0].public_id,componentPublicId:input.componentPublicId,status:'ACTIVE'};
  });
}
async function listInventory(orgId, branchId, status) {
  const [rows] = await pool.execute(
    "SELECT c.public_id AS publicId,c.component_code AS componentCode,c.component_type_code AS componentTypeCode,c.blood_group AS bloodGroup,c.rh_type AS rhType,c.volume_ml AS volumeMl,c.status,c.expires_at AS expiresAt,l.public_id AS locationPublicId,l.name AS locationName,rd.decision_mode AS releaseMode,bgv.verification_mode AS bloodGroupVerificationMode,EXISTS (SELECT 1 FROM lab_samples ds JOIN lab_test_runs dtr ON dtr.lab_sample_id=ds.id JOIN lab_test_catalog dtc ON dtc.id=dtr.test_catalog_id WHERE ds.collected_unit_id=c.collected_unit_id AND (dtc.catalogue_kind='SIMULATED' OR dtc.approval_mode='DEMO' OR dtr.review_mode='DEMO' OR dtr.performed_by_user_id=dtr.reviewed_by_user_id)) AS isDemo FROM components c JOIN organizations o ON o.id=c.organization_id JOIN blood_bank_branches b ON b.id=c.branch_id LEFT JOIN inventory_locations l ON l.id=c.storage_location_id LEFT JOIN component_release_decisions rd ON rd.id=(SELECT MAX(x.id) FROM component_release_decisions x WHERE x.component_id=c.id) LEFT JOIN component_blood_group_verifications bgv ON bgv.id=(SELECT MAX(x.id) FROM component_blood_group_verifications x WHERE x.component_id=c.id) WHERE o.public_id=? AND b.public_id=? AND (? IS NULL OR c.status=?) ORDER BY c.expires_at LIMIT 300",
    [orgId,branchId,status||null,status||null]);
  return rows;
}
async function listInventoryLocations(orgId, branchId) {
  const [rows] = await pool.execute(
    "SELECT l.public_id AS publicId,l.location_code AS code,l.name,l.location_type AS type,l.status FROM inventory_locations l JOIN organizations o ON o.id=l.organization_id JOIN blood_bank_branches b ON b.id=l.branch_id WHERE o.public_id=? AND b.public_id=? ORDER BY l.location_type,l.location_code",
    [orgId,branchId]);
  return rows;
}
async function createLocation(orgId, branchId, input) {
  const [rows] = await pool.execute("INSERT INTO inventory_locations (public_id,organization_id,branch_id,location_code,name,location_type,status) SELECT UUID(),o.id,b.id,?,?,?,'ACTIVE' FROM organizations o JOIN blood_bank_branches b ON b.organization_id=o.id WHERE o.public_id=? AND b.public_id=? AND o.status='ACTIVE' AND b.status='ACTIVE'",[input.code,input.name,input.type,orgId,branchId]);
  if(!rows.affectedRows) throw notFound('BRANCH_NOT_FOUND','Active branch not found.');
  const [result] = await pool.execute("SELECT public_id AS publicId,location_code AS code,name,location_type AS type,status FROM inventory_locations WHERE id=?",[rows.insertId]);
  return result[0];
}
async function moveComponent(orgId, branchId, actorId, input) {
  return tx(async c => {
    const [cs] = await c.execute("SELECT id,status,storage_location_id FROM components WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.componentPublicId,orgId,branchId]);
    const component=cs[0]; if(!component) throw notFound('COMPONENT_NOT_FOUND','Component not found.');
    if(!['QUARANTINED','RELEASED','PROCESSING'].includes(component.status)) throw new HttpError(409,'COMPONENT_MOVEMENT_BLOCKED','Components in this lifecycle state cannot be moved through ordinary inventory movement.');
    const [ls] = await c.execute("SELECT id,location_type FROM inventory_locations WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) AND status='ACTIVE'",[input.locationPublicId,orgId,branchId]);
    if(!ls[0]) throw notFound('LOCATION_NOT_FOUND','Active inventory location not found.');
    if(component.storage_location_id!==null && Number(component.storage_location_id)===Number(ls[0].id)) throw new HttpError(409,'COMPONENT_ALREADY_AT_LOCATION','This component is already assigned to the selected inventory location. Choose a different destination.');
    if(component.status==='QUARANTINED' && ls[0].location_type!=='QUARANTINE') throw new HttpError(409,'QUARANTINE_LOCATION_REQUIRED','Quarantined components may only be moved to a quarantine location.');
    if(component.status==='RELEASED' && ls[0].location_type!=='STORAGE') throw new HttpError(409,'RELEASED_STORAGE_LOCATION_REQUIRED','Released components must be placed in an active storage location.');
    const from=component.storage_location_id;
    await c.execute("UPDATE components SET storage_location_id=? WHERE id=?",[ls[0].id,component.id]);
    await c.execute("INSERT INTO inventory_movements (public_id,component_id,organization_id,branch_id,from_location_id,to_location_id,movement_type,performed_by_user_id,occurred_at,reason) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),(SELECT id FROM blood_bank_branches WHERE public_id=?),?,?,'MOVE',?,UTC_TIMESTAMP(3),?)",[component.id,orgId,branchId,from,ls[0].id,actorId,input.reason||null]);
    return {componentPublicId:input.componentPublicId,locationPublicId:input.locationPublicId,status:component.status};
  });
}
async function listEligibleLabUnits(orgId,branchId) {
 const [rows]=await pool.execute("SELECT u.public_id AS publicId,u.unit_code AS unitCode,u.status,usr.full_name AS donorName FROM collected_units u JOIN donations d ON d.id=u.donation_id JOIN donors dn ON dn.id=d.donor_id JOIN users usr ON usr.id=dn.user_id WHERE d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) AND u.status IN ('QUARANTINED','PENDING_TESTING') AND NOT EXISTS (SELECT 1 FROM lab_samples s WHERE s.collected_unit_id=u.id) ORDER BY d.collected_at DESC LIMIT 200",[orgId,branchId]); return rows;
}
async function listSampleTests(orgId,branchId,samplePublicId) {
 const [rows]=await pool.execute("SELECT tr.public_id AS publicId,tc.test_code AS testCode,tr.run_reference AS runReference,tr.result_code AS resultCode,tr.result_summary AS resultSummary,tr.instrument_reference AS instrumentReference,tr.status,tr.performed_at AS performedAt,tr.reviewed_by_user_id AS reviewedBy,tr.performed_by_user_id AS performedBy,reviewer.full_name AS reviewedByName,tr.reviewed_by_role_code AS reviewedByRoleCode,tr.review_mode AS reviewMode,tr.reviewed_at AS reviewedAt,tr.review_notes AS reviewNotes FROM lab_test_runs tr JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id JOIN lab_samples s ON s.id=tr.lab_sample_id JOIN collected_units u ON u.id=s.collected_unit_id JOIN donations d ON d.id=u.donation_id LEFT JOIN users reviewer ON reviewer.id=tr.reviewed_by_user_id WHERE s.public_id=? AND d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) ORDER BY tr.performed_at",[samplePublicId,orgId,branchId]); return rows;
}
async function listSamples(orgId, branchId) {
  const [rows] = await pool.execute("SELECT s.public_id AS publicId,s.sample_code AS sampleCode,s.sampled_at AS sampledAt,s.status,u.unit_code AS unitCode FROM lab_samples s JOIN collected_units u ON u.id=s.collected_unit_id JOIN donations d ON d.id=u.donation_id JOIN organizations o ON o.id=d.organization_id JOIN blood_bank_branches b ON b.id=d.branch_id WHERE o.public_id=? AND b.public_id=? ORDER BY s.sampled_at DESC LIMIT 200",[orgId,branchId]);
  return rows;
}
async function createSample(orgId, branchId, actorId, input) {
  return tx(async c => {
    const [units] = await c.execute("SELECT u.id,u.status FROM collected_units u JOIN donations d ON d.id=u.donation_id WHERE u.public_id=? AND d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.unitPublicId,orgId,branchId]);
    if(!units[0]) throw notFound('COLLECTED_UNIT_NOT_FOUND','Collected unit not found in this branch.');
    if(!['QUARANTINED','PENDING_TESTING'].includes(units[0].status)) throw new HttpError(409,'UNIT_NOT_AWAITING_TESTING','The unit is not awaiting laboratory testing.');
    const [existing] = await c.execute("SELECT id FROM lab_samples WHERE collected_unit_id=? LIMIT 1 FOR UPDATE",[units[0].id]);
    if(existing[0]) throw new HttpError(409,'SAMPLE_ALREADY_REGISTERED','A laboratory sample is already registered for this collected unit.');
    const [r] = await c.execute("INSERT INTO lab_samples (public_id,collected_unit_id,sample_code,sampled_at,collected_by_user_id,status) VALUES (UUID(),?,?,UTC_TIMESTAMP(3),?,'RECEIVED')",[units[0].id,input.sampleCode,actorId]);
    await c.execute("UPDATE collected_units SET status='PENDING_TESTING' WHERE id=?",[units[0].id]);
    const [rows] = await c.execute("SELECT public_id AS publicId,sample_code AS sampleCode,status FROM lab_samples WHERE id=?",[r.insertId]); return rows[0];
  });
}
const simulatedCatalogueEnabled = () => process.env.NODE_ENV !== 'production' && ['development','test'].includes(process.env.APP_ENV) && process.env.DB_SEED_SIMULATED_LAB_CATALOGUE === 'true';
async function listTestCatalog(orgId) {
  const [rows] = await pool.execute(
    "SELECT test_code AS testCode,name,description,is_required AS isRequired,active_from AS activeFrom,active_to AS activeTo,protocol_version AS protocolVersion,catalogue_kind AS catalogueKind FROM lab_test_catalog WHERE status='ACTIVE' AND active_from<=CURRENT_DATE() AND (active_to IS NULL OR active_to>=CURRENT_DATE()) AND ((catalogue_kind='REAL' AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND (?=TRUE OR approval_mode<>'DEMO')) OR (catalogue_kind='SIMULATED' AND organization_id IS NULL AND ?=TRUE)) ORDER BY catalogue_kind,test_code",
    [orgId,env.demoSuperUserMode,simulatedCatalogueEnabled()]
  );
  return rows;
}
async function listCatalogueEntries(orgId) {
  const [rows] = await pool.execute(
    "SELECT c.test_code AS testCode,c.name,c.description,c.is_required AS isRequired,c.active_from AS activeFrom,c.active_to AS activeTo,c.protocol_version AS protocolVersion,c.status,c.catalogue_kind AS catalogueKind,c.submitted_at AS submittedAt,c.approved_at AS approvedAt,c.approval_reference AS approvalReference,c.approval_mode AS approvalMode,creator.full_name AS createdBy,approver.full_name AS approvedBy FROM lab_test_catalog c JOIN organizations o ON o.id=c.organization_id LEFT JOIN users creator ON creator.id=c.created_by_user_id LEFT JOIN users approver ON approver.id=c.approved_by_user_id WHERE o.public_id=? ORDER BY c.updated_at DESC,c.test_code",
    [orgId]
  );
  return rows;
}
async function writeCatalogueAudit(c, catalogId, organizationId, actorId, actionCode, snapshot, approvalReference=null) {
  await c.execute("INSERT INTO lab_test_catalog_audit (lab_test_catalog_id,organization_id,actor_user_id,action_code,approval_reference,change_snapshot) VALUES (?,?,?,?,?,?)",
    [catalogId,organizationId,actorId,actionCode,approvalReference,JSON.stringify(snapshot)]);
}
async function createCatalogueEntry(orgId,actorId,input) {
  return tx(async c=>{
    const [org]=await c.execute("SELECT id FROM organizations WHERE public_id=? AND organization_type='BLOOD_BANK' AND status='ACTIVE'",[orgId]);
    if(!org[0]) throw notFound('BLOOD_BANK_NOT_FOUND','Active blood bank organization not found.');
    const [r]=await c.execute("INSERT INTO lab_test_catalog (organization_id,test_code,name,description,is_required,active_from,active_to,status,protocol_version,catalogue_kind,created_by_user_id) VALUES (?,?,?,?,?,?,?,'DRAFT',?,'REAL',?)",
      [org[0].id,input.testCode,input.name,input.description||null,input.isRequired,input.activeFrom,input.activeTo||null,input.protocolVersion,actorId]);
    const snapshot={testCode:input.testCode,name:input.name,description:input.description||null,isRequired:input.isRequired,activeFrom:input.activeFrom,activeTo:input.activeTo||null,protocolVersion:input.protocolVersion};
    await writeCatalogueAudit(c,r.insertId,org[0].id,actorId,'CREATED',snapshot);
    return {testCode:input.testCode,status:'DRAFT',catalogueKind:'REAL'};
  });
}
async function updateCatalogueEntry(orgId,actorId,testCode,input) {
  if(input.testCode!==testCode) throw new HttpError(422,'CATALOGUE_CODE_MISMATCH','The catalogue test code cannot be changed while editing a draft.');
  return tx(async c=>{
    const [rows]=await c.execute("SELECT c.id,c.organization_id,c.status FROM lab_test_catalog c JOIN organizations o ON o.id=c.organization_id WHERE o.public_id=? AND c.test_code=? AND c.catalogue_kind='REAL' FOR UPDATE",[orgId,testCode]);
    const item=rows[0]; if(!item) throw notFound('LAB_CATALOGUE_ENTRY_NOT_FOUND','Catalogue entry not found.');
    if(item.status!=='DRAFT') throw new HttpError(409,'LAB_CATALOGUE_NOT_EDITABLE','Only draft catalogue entries can be edited.');
    await c.execute("UPDATE lab_test_catalog SET name=?,description=?,is_required=?,active_from=?,active_to=?,protocol_version=? WHERE id=?",
      [input.name,input.description||null,input.isRequired,input.activeFrom,input.activeTo||null,input.protocolVersion,item.id]);
    await writeCatalogueAudit(c,item.id,item.organization_id,actorId,'UPDATED',input);
    return {testCode,status:'DRAFT'};
  });
}
async function submitCatalogueEntry(orgId,actorId,testCode) {
  return tx(async c=>{
    const [rows]=await c.execute("SELECT c.id,c.organization_id,c.status,c.test_code AS testCode,c.name,c.protocol_version AS protocolVersion FROM lab_test_catalog c JOIN organizations o ON o.id=c.organization_id WHERE o.public_id=? AND c.test_code=? AND c.catalogue_kind='REAL' FOR UPDATE",[orgId,testCode]);
    const item=rows[0]; if(!item) throw notFound('LAB_CATALOGUE_ENTRY_NOT_FOUND','Catalogue entry not found.');
    if(item.status!=='DRAFT') throw new HttpError(409,'LAB_CATALOGUE_NOT_DRAFT','Only draft entries can be submitted.');
    await c.execute("UPDATE lab_test_catalog SET status='SUBMITTED',submitted_at=UTC_TIMESTAMP(3) WHERE id=?",[item.id]);
    await writeCatalogueAudit(c,item.id,item.organization_id,actorId,'SUBMITTED',{testCode:item.testCode,name:item.name,protocolVersion:item.protocolVersion});
    return {testCode,status:'SUBMITTED'};
  });
}
async function approveCatalogueEntry(orgId,branchId,actorId,testCode,input) {
  return tx(async c=>{
    const [rows]=await c.execute("SELECT c.id,c.organization_id,c.status,c.created_by_user_id AS creator,c.test_code AS testCode,c.protocol_version AS protocolVersion FROM lab_test_catalog c JOIN organizations o ON o.id=c.organization_id WHERE o.public_id=? AND c.test_code=? AND c.catalogue_kind='REAL' FOR UPDATE",[orgId,testCode]);
    const item=rows[0]; if(!item) throw notFound('LAB_CATALOGUE_ENTRY_NOT_FOUND','Catalogue entry not found.');
    if(item.status!=='SUBMITTED') throw new HttpError(409,'LAB_CATALOGUE_NOT_SUBMITTED','Only submitted entries can be approved.');
    const [approverRoles]=await c.execute(
      "SELECT r.code FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=? AND ura.revoked_at IS NULL AND r.is_active=TRUE AND (r.code='MEDICAL_OFFICER' OR (?=TRUE AND r.code='BLOOD_BANK_SUPER_USER')) AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=? AND organization_id=?)) ORDER BY CASE r.code WHEN 'BLOOD_BANK_SUPER_USER' THEN 1 WHEN 'MEDICAL_OFFICER' THEN 2 ELSE 3 END LIMIT 1",
      [actorId,item.organization_id,env.demoSuperUserMode,branchId,item.organization_id]
    );
    const approverRoleCode=approverRoles[0]?.code;
    if(!approverRoleCode) throw new HttpError(403,'CATALOGUE_APPROVAL_ROLE_REQUIRED','Only an authorized Medical Officer, or a Blood Bank Super User in development/test mode, may approve a real laboratory catalogue entry.');
    const demoApproval=env.demoSuperUserMode && approverRoleCode==='BLOOD_BANK_SUPER_USER';
    if(Number(item.creator)===Number(actorId) && !demoApproval) throw new HttpError(409,'CATALOGUE_SELF_APPROVAL_NOT_ALLOWED','The catalogue author cannot approve their own entry outside Demo Super User mode.');
    const [activeVersion]=await c.execute("SELECT id FROM lab_test_catalog WHERE organization_id=? AND test_code=? AND status='ACTIVE' AND id<>? LIMIT 1 FOR UPDATE",[item.organization_id,item.testCode,item.id]);
    if(activeVersion[0]) throw new HttpError(409,'CATALOGUE_VERSION_ALREADY_ACTIVE','Retire the currently active version before approving a replacement.');
    await c.execute("UPDATE lab_test_catalog SET status='ACTIVE',approved_by_user_id=?,approved_at=UTC_TIMESTAMP(3),approval_reference=?,approval_mode=? WHERE id=?",[actorId,input.approvalReference,demoApproval?'DEMO':'CLINICAL',item.id]);
    await writeCatalogueAudit(c,item.id,item.organization_id,actorId,'APPROVED',{testCode:item.testCode,protocolVersion:item.protocolVersion,approvalMode:demoApproval?'DEMO':'CLINICAL'},input.approvalReference);
    return {testCode,status:'ACTIVE',approved:true,approvalMode:demoApproval?'DEMO':'CLINICAL'};
  });
}
async function retireCatalogueEntry(orgId,actorId,testCode) {
  return tx(async c=>{
    const [rows]=await c.execute("SELECT c.id,c.organization_id,c.status FROM lab_test_catalog c JOIN organizations o ON o.id=c.organization_id WHERE o.public_id=? AND c.test_code=? AND c.catalogue_kind='REAL' FOR UPDATE",[orgId,testCode]);
    const item=rows[0]; if(!item) throw notFound('LAB_CATALOGUE_ENTRY_NOT_FOUND','Catalogue entry not found.');
    if(item.status!=='ACTIVE') throw new HttpError(409,'LAB_CATALOGUE_NOT_ACTIVE','Only active entries can be retired.');
    await c.execute("UPDATE lab_test_catalog SET status='RETIRED',active_to=LEAST(COALESCE(active_to,CURRENT_DATE()),CURRENT_DATE()) WHERE id=?",[item.id]);
    await writeCatalogueAudit(c,item.id,item.organization_id,actorId,'RETIRED',{testCode});
    return {testCode,status:'RETIRED'};
  });
}
async function recordTest(samplePublicId,orgId,branchId,actorId,input) {
  return tx(async c => {
    const [samples] = await c.execute("SELECT s.id,s.status FROM lab_samples s JOIN collected_units u ON u.id=s.collected_unit_id JOIN donations d ON d.id=u.donation_id WHERE s.public_id=? AND d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[samplePublicId,orgId,branchId]);
    if(!samples[0]) throw notFound('LAB_SAMPLE_NOT_FOUND','Laboratory sample not found.');
    if(!['RECEIVED','IN_TESTING'].includes(samples[0].status)) throw new HttpError(409,'LAB_SAMPLE_CLOSED','This sample is not open for test entry.');
    const [catalog] = await c.execute("SELECT id,protocol_version FROM lab_test_catalog WHERE test_code=? AND status='ACTIVE' AND active_from<=CURRENT_DATE() AND (active_to IS NULL OR active_to>=CURRENT_DATE()) AND ((catalogue_kind='REAL' AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND (?=TRUE OR approval_mode<>'DEMO')) OR (catalogue_kind='SIMULATED' AND organization_id IS NULL AND ?=TRUE))",[input.testCode,orgId,env.demoSuperUserMode,simulatedCatalogueEnabled()]);
    if(!catalog[0]) throw notFound('TEST_CATALOG_NOT_ACTIVE','The requested test code is not in the active approved catalogue.');
    const [r] = await c.execute("INSERT INTO lab_test_runs (public_id,lab_sample_id,test_catalog_id,run_reference,performed_at,performed_by_user_id,result_code,result_summary,instrument_reference,status) VALUES (UUID(),?,?,?,UTC_TIMESTAMP(3),?,?,?,?,'COMPLETED')",[samples[0].id,catalog[0].id,input.runReference,actorId,input.resultCode,input.resultSummary||null,input.instrumentReference||null]);
    await c.execute("UPDATE lab_samples SET status='IN_TESTING' WHERE id=?",[samples[0].id]);
    const [created]=await c.execute("SELECT public_id FROM lab_test_runs WHERE id=?",[r.insertId]);
    return {publicId:created[0].public_id,samplePublicId,testCode:input.testCode,resultCode:input.resultCode,protocolVersion:catalog[0].protocol_version,status:'AWAITING_REVIEW'};
  });
}
async function reviewTest(runPublicId,orgId,branchId,actorId,input) {
  return tx(async c => {
    const [rows] = await c.execute("SELECT tr.id,tr.performed_by_user_id AS performer,tr.status,tr.reviewed_by_user_id AS reviewer FROM lab_test_runs tr JOIN lab_samples s ON s.id=tr.lab_sample_id JOIN collected_units u ON u.id=s.collected_unit_id JOIN donations d ON d.id=u.donation_id WHERE tr.public_id=? AND d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[runPublicId,orgId,branchId]);
    const run=rows[0]; if(!run) throw notFound('TEST_RUN_NOT_FOUND','Test run not found.');
    if(run.reviewer) throw new HttpError(409,'TEST_ALREADY_REVIEWED','This test run has already been reviewed.');
    if(run.status!=='COMPLETED') throw new HttpError(409,'TEST_RUN_NOT_REVIEWABLE','Only completed test runs can be reviewed.');

    const [reviewerRoles] = await c.execute(
      "SELECT r.code FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND (r.code='MEDICAL_OFFICER' OR (?=TRUE AND r.code='BLOOD_BANK_SUPER_USER')) AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) ORDER BY CASE r.code WHEN 'BLOOD_BANK_SUPER_USER' THEN 1 WHEN 'MEDICAL_OFFICER' THEN 2 ELSE 3 END LIMIT 1",
      [actorId,orgId,env.demoSuperUserMode,branchId]
    );
    const reviewerRoleCode=reviewerRoles[0]?.code;
    if(!reviewerRoleCode) throw new HttpError(403,'LAB_REVIEW_ROLE_REQUIRED','Only an authorized Medical Officer or Blood Bank Super User may review laboratory results.');
    const isSelfReview=Number(run.performer)===Number(actorId);
    const isDemoReview=env.demoSuperUserMode && reviewerRoleCode==='BLOOD_BANK_SUPER_USER';
    if(isSelfReview && !isDemoReview) {
      throw new HttpError(409,'SELF_REVIEW_NOT_ALLOWED','Independent review is required outside Demo Super User mode.');
    }

    await c.execute("UPDATE lab_test_runs SET status=?,reviewed_by_user_id=?,reviewed_by_role_code=?,review_mode=?,reviewed_at=UTC_TIMESTAMP(3),review_notes=? WHERE id=?", [input.accepted?'COMPLETED':'INVALID',actorId,reviewerRoleCode,isDemoReview?'DEMO':'INDEPENDENT',input.notes||null,run.id]);
    await c.execute("UPDATE lab_samples s JOIN lab_test_runs tr ON tr.lab_sample_id=s.id SET s.status='COMPLETED' WHERE s.id=(SELECT lab_sample_id FROM lab_test_runs WHERE id=?) AND NOT EXISTS (SELECT 1 FROM lab_test_runs x WHERE x.lab_sample_id=s.id AND x.status='INVALID')",[run.id]);
    return {publicId:runPublicId,reviewed:true,reviewedBy:actorId,reviewedByRoleCode:reviewerRoleCode,reviewerLabel:reviewerRoleCode==='BLOOD_BANK_SUPER_USER'?(isDemoReview?'SUPER USER APPROVED — DEMO MODE':'SUPER USER APPROVED'):'MEDICAL OFFICER REVIEWED',reviewMode:isDemoReview?'DEMO':'INDEPENDENT',decision:input.accepted?'ACCEPTED':'REJECTED',reviewNotes:input.notes||null};
  });
}
async function listComponents(orgId, branchId) {
 const [rows]=await pool.execute("SELECT c.public_id AS publicId,c.component_code AS componentCode,c.component_type_code AS componentTypeCode,c.blood_group AS bloodGroup,c.status,c.expires_at AS expiresAt,release_user.full_name AS releasedBy,rd.decision_mode AS releaseMode,bgv.verification_mode AS bloodGroupVerificationMode,bgv.evidence_reference AS bloodGroupEvidenceReference,bgv.verified_at AS bloodGroupVerifiedAt,bgverifier.full_name AS bloodGroupVerifiedBy,EXISTS (SELECT 1 FROM lab_samples ds JOIN lab_test_runs dtr ON dtr.lab_sample_id=ds.id JOIN lab_test_catalog dtc ON dtc.id=dtr.test_catalog_id WHERE ds.collected_unit_id=c.collected_unit_id AND (dtc.catalogue_kind='SIMULATED' OR dtc.approval_mode='DEMO' OR dtr.review_mode='DEMO' OR dtr.performed_by_user_id=dtr.reviewed_by_user_id)) AS isDemo FROM components c LEFT JOIN component_release_decisions rd ON rd.component_id=c.id AND rd.id=(SELECT MAX(latest.id) FROM component_release_decisions latest WHERE latest.component_id=c.id) LEFT JOIN users release_user ON release_user.id=rd.decided_by_user_id LEFT JOIN component_blood_group_verifications bgv ON bgv.id=(SELECT MAX(latest.id) FROM component_blood_group_verifications latest WHERE latest.component_id=c.id) LEFT JOIN users bgverifier ON bgverifier.id=bgv.verified_by_user_id WHERE c.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND c.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) ORDER BY c.created_at DESC LIMIT 300",[orgId,branchId]); return rows;
}
async function listComponentProcessableUnits(orgId,branchId) {
 const [rows]=await pool.execute(
  "SELECT u.public_id AS publicId,u.unit_code AS unitCode,u.status,usr.full_name AS donorName FROM collected_units u JOIN donations d ON d.id=u.donation_id JOIN donors dn ON dn.id=d.donor_id JOIN users usr ON usr.id=dn.user_id WHERE d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) AND u.status IN ('PENDING_TESTING','QUARANTINED','PROCESSING','COMPLETED') AND EXISTS (SELECT 1 FROM lab_samples s WHERE s.collected_unit_id=u.id AND s.status='COMPLETED' AND EXISTS (SELECT 1 FROM lab_test_runs tr WHERE tr.lab_sample_id=s.id) AND NOT EXISTS (SELECT 1 FROM lab_test_runs tr WHERE tr.lab_sample_id=s.id AND (tr.reviewed_by_user_id IS NULL OR tr.status='INVALID')) AND (?=TRUE OR NOT EXISTS (SELECT 1 FROM lab_test_runs tr JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id WHERE tr.lab_sample_id=s.id AND tc.catalogue_kind='SIMULATED')) AND (?=TRUE OR NOT EXISTS (SELECT 1 FROM lab_test_runs tr JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id WHERE tr.lab_sample_id=s.id AND (tc.catalogue_kind='SIMULATED' OR tc.approval_mode='DEMO' OR tr.review_mode='DEMO' OR tr.performed_by_user_id=tr.reviewed_by_user_id)))) ORDER BY d.collected_at DESC LIMIT 200",
  [orgId,branchId,env.demoSuperUserMode,env.demoSuperUserMode]
 );
 return rows;
}
async function createComponent(orgId, branchId, actorId, input) {
 return tx(async c=>{
  const [u]=await c.execute("SELECT u.id,u.donation_id,u.status,d.id AS donationId,dn.blood_group,dn.blood_group_source FROM collected_units u JOIN donations d ON d.id=u.donation_id JOIN donors dn ON dn.id=d.donor_id WHERE u.public_id=? AND d.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND d.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.unitPublicId,orgId,branchId]);
  if(!u[0]) throw notFound('COLLECTED_UNIT_NOT_FOUND','Collected unit not found.');
  if(!['PENDING_TESTING','QUARANTINED','PROCESSING','COMPLETED'].includes(u[0].status)) throw new HttpError(409,'UNIT_NOT_PROCESSABLE','Unit is not in a processable quarantine state.');
  const [samples]=await c.execute("SELECT s.id FROM lab_samples s WHERE s.collected_unit_id=? AND s.status='COMPLETED' AND EXISTS (SELECT 1 FROM lab_test_runs tr WHERE tr.lab_sample_id=s.id) AND NOT EXISTS (SELECT 1 FROM lab_test_runs tr WHERE tr.lab_sample_id=s.id AND (tr.reviewed_by_user_id IS NULL OR tr.status='INVALID')) AND (?=TRUE OR NOT EXISTS (SELECT 1 FROM lab_test_runs tr JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id WHERE tr.lab_sample_id=s.id AND tc.catalogue_kind='SIMULATED')) AND (?=TRUE OR NOT EXISTS (SELECT 1 FROM lab_test_runs tr JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id WHERE tr.lab_sample_id=s.id AND (tc.approval_mode='DEMO' OR tr.review_mode='DEMO' OR tr.performed_by_user_id=tr.reviewed_by_user_id))) ORDER BY s.sampled_at DESC LIMIT 1 FOR UPDATE",[u[0].id,env.demoSuperUserMode,env.demoSuperUserMode]);
  if(!samples[0]) throw new HttpError(409,'LAB_SAMPLE_NOT_CLEARED','A completed sample with independently reviewed, non-invalid, non-simulated test runs is required before component processing.');
  const [r]=await c.execute("INSERT INTO components (public_id,collected_unit_id,donation_id,organization_id,branch_id,component_code,component_type_code,blood_group,rh_type,volume_ml,processed_at,expires_at,status) VALUES (UUID(),?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?,'QUARANTINED')",[u[0].id,u[0].donationId,(await c.execute("SELECT id FROM organizations WHERE public_id=?",[orgId]))[0][0].id,(await c.execute("SELECT id FROM blood_bank_branches WHERE public_id=?",[branchId]))[0][0].id,input.componentCode,input.componentTypeCode,u[0].blood_group_source==='VERIFIED'?u[0].blood_group:null,u[0].blood_group_source==='VERIFIED'?u[0].blood_group.slice(-1):null,input.volumeMl||null,input.expiresAt?new Date(input.expiresAt):null]);
  await c.execute("UPDATE collected_units SET status='PROCESSING' WHERE id=?",[u[0].id]);
  const [rows]=await c.execute("SELECT public_id AS publicId,component_code AS componentCode,status FROM components WHERE id=?",[r.insertId]); return rows[0];
 });
}
async function verifyComponentBloodGroupDemo(orgId,branchId,actorId,publicId,input) {
 if(!env.demoSuperUserMode) throw new HttpError(403,'DEMO_BLOOD_GROUP_VERIFICATION_DISABLED','Simulated blood-group verification is available only in Demo Super User mode.');
 return tx(async c=>{
  const [components]=await c.execute("SELECT id,status,blood_group FROM components WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const component=components[0];
  if(!component) throw notFound('COMPONENT_NOT_FOUND','Component not found in this branch.');
  if(component.status!=='QUARANTINED') throw new HttpError(409,'COMPONENT_NOT_QUARANTINED','Blood-group demonstration data can only be recorded while the component is quarantined.');
  if(component.blood_group) throw new HttpError(409,'BLOOD_GROUP_ALREADY_RECORDED','A blood group is already present. Do not overwrite an existing group through the demo workflow.');
  const [roles]=await c.execute("SELECT 1 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND r.code='BLOOD_BANK_SUPER_USER' AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) LIMIT 1",[actorId,orgId,branchId]);
  if(!roles[0]) throw new HttpError(403,'DEMO_SUPER_USER_REQUIRED','Only the scoped Blood Bank Super User can record demo blood-group data.');
  const [existing]=await c.execute("SELECT id FROM component_blood_group_verifications WHERE component_id=? LIMIT 1",[component.id]);
  if(existing[0]) throw new HttpError(409,'BLOOD_GROUP_VERIFICATION_EXISTS','A blood-group verification record already exists for this component.');
  await c.execute("UPDATE components SET blood_group=?,rh_type=? WHERE id=?",[input.bloodGroup,input.bloodGroup.endsWith('+')?'+':'-',component.id]);
  await c.execute("INSERT INTO component_blood_group_verifications (public_id,component_id,blood_group,verification_mode,evidence_reference,verified_by_user_id,verified_at,notes) VALUES (UUID(),?,?,'DEMO',?,?,UTC_TIMESTAMP(3),?)",[component.id,input.bloodGroup,input.evidenceReference,actorId,input.notes||null]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),(SELECT id FROM users WHERE id=?),(SELECT id FROM organizations WHERE public_id=?),'COMPONENT_BLOOD_GROUP_DEMO_RECORDED','COMPONENT',?,'SUCCESS',JSON_OBJECT('bloodGroup',?,'verificationMode','DEMO','evidenceReference',?))",[actorId,orgId,publicId,input.bloodGroup,input.evidenceReference]);
  return {componentPublicId:publicId,bloodGroup:input.bloodGroup,verificationMode:'DEMO',verified:true,clinicalVerification:false};
 });
}
async function releaseComponent(orgId, branchId, actorId, input) {
 return tx(async c=>{
  const [cs]=await c.execute("SELECT c.id,c.status,c.organization_id AS organizationId FROM components c WHERE c.public_id=? AND c.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND c.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.componentPublicId,orgId,branchId]);
  if(!cs[0]) throw notFound('COMPONENT_NOT_FOUND','Component not found.');
  if(cs[0].status!=='QUARANTINED') throw new HttpError(409,'COMPONENT_NOT_QUARANTINED','Only quarantined components can receive a release decision.');
  const [catalogCount]=await c.execute("SELECT COUNT(*) AS total FROM lab_test_catalog WHERE organization_id=? AND catalogue_kind='REAL' AND status='ACTIVE' AND is_required=TRUE AND active_from<=CURRENT_DATE() AND (active_to IS NULL OR active_to>=CURRENT_DATE()) AND (?=TRUE OR approval_mode<>'DEMO')",[cs[0].organizationId,env.demoSuperUserMode]);
  if(Number(catalogCount[0].total)===0) throw new HttpError(409,'APPROVED_TEST_CATALOG_NOT_CONFIGURED','No active required laboratory tests are configured; release is blocked until the qualified laboratory owner configures the approved catalogue.');
  const [required]=await c.execute("SELECT tc.test_code FROM lab_test_catalog tc WHERE tc.organization_id=? AND tc.catalogue_kind='REAL' AND tc.status='ACTIVE' AND tc.is_required=TRUE AND tc.active_from<=CURRENT_DATE() AND (tc.active_to IS NULL OR tc.active_to>=CURRENT_DATE()) AND (?=TRUE OR tc.approval_mode<>'DEMO') AND NOT EXISTS (SELECT 1 FROM component_test_results ctr WHERE ctr.component_id=? AND ctr.test_code=tc.test_code AND ctr.id=(SELECT MAX(latest.id) FROM component_test_results latest WHERE latest.component_id=ctr.component_id AND latest.test_code=ctr.test_code) AND ctr.reviewed_by_user_id IS NOT NULL AND ctr.review_decision='ACCEPT' AND ctr.protocol_version=? AND (?=TRUE OR ctr.review_mode<>'DEMO'))",[cs[0].organizationId,env.demoSuperUserMode,cs[0].id,input.protocolVersion,env.demoSuperUserMode]);
  if(required.length) throw new HttpError(409,'REQUIRED_TESTS_NOT_REVIEWED',env.demoSuperUserMode?'All currently required active tests must have an accepted review under the selected protocol version. Demo Super User self-reviews are recorded as DEMO — NOT CLINICAL.':'All currently required active tests must have independently reviewed results under the selected protocol version before release can be considered.',required.map(x=>({testCode:x.test_code})));
  const [demoLabReviews]=await c.execute("SELECT 1 FROM components cp JOIN lab_samples s ON s.collected_unit_id=cp.collected_unit_id JOIN lab_test_runs tr ON tr.lab_sample_id=s.id JOIN lab_test_catalog tc ON tc.id=tr.test_catalog_id WHERE cp.id=? AND (tc.approval_mode='DEMO' OR tr.review_mode='DEMO' OR tr.performed_by_user_id=tr.reviewed_by_user_id) LIMIT 1",[cs[0].id]);
  const [demoBloodGroupVerification]=await c.execute("SELECT 1 FROM component_blood_group_verifications WHERE component_id=? AND verification_mode='DEMO' LIMIT 1",[cs[0].id]);
  if(demoBloodGroupVerification[0] && !env.demoSuperUserMode) throw new HttpError(409,'DEMO_BLOOD_GROUP_NOT_CLINICAL','A demo-only blood-group entry cannot be used for clinical component release.');
  if(demoLabReviews[0] && !env.demoSuperUserMode) throw new HttpError(409,'DEMO_LAB_APPROVAL_NOT_CLINICAL','A component based on Demo Super User laboratory approval cannot be clinically released outside the demo environment.');
  const [demoComponentReviews]=await c.execute("SELECT 1 FROM component_test_results WHERE component_id=? AND (review_mode='DEMO' OR (reviewed_by_user_id IS NOT NULL AND performed_by_user_id=reviewed_by_user_id)) LIMIT 1",[cs[0].id]);
  if(demoComponentReviews[0] && !env.demoSuperUserMode) throw new HttpError(409,'DEMO_COMPONENT_REVIEW_NOT_CLINICAL','A component with Demo Super User test reviews cannot be clinically released outside the demo environment.');
  const [actors]=await c.execute("SELECT performed_by_user_id AS actorId FROM component_test_results WHERE component_id=? UNION SELECT reviewed_by_user_id AS actorId FROM component_test_results WHERE component_id=? AND reviewed_by_user_id IS NOT NULL",[cs[0].id,cs[0].id]);
  const [demoRole]=env.demoSuperUserMode?await c.execute("SELECT 1 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=? AND ura.revoked_at IS NULL AND r.is_active=TRUE AND r.code='BLOOD_BANK_SUPER_USER' AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=? AND organization_id=?)) LIMIT 1",[actorId,cs[0].organizationId,branchId,cs[0].organizationId]):[[]];
  const isDemoRelease=!!demoRole.length || !!demoBloodGroupVerification[0];
  if(actors.some(x=>Number(x.actorId)===Number(actorId)) && !isDemoRelease) throw new HttpError(409,'RELEASE_SELF_APPROVAL_NOT_ALLOWED','The release decision must be made by a different authorized person outside Demo Super User mode.');
  await c.execute("INSERT INTO component_release_decisions (component_id,decision,decision_reason,decided_by_user_id,decided_at,protocol_version,decision_mode) VALUES (?,'RELEASE',?,?,UTC_TIMESTAMP(3),?,?)",[cs[0].id,input.reason,actorId,input.protocolVersion,isDemoRelease?'DEMO':'CLINICAL']);
  await c.execute("UPDATE components SET status='RELEASED' WHERE id=?",[cs[0].id]);
  const [rows]=await c.execute("SELECT public_id AS publicId,status FROM components WHERE id=?",[cs[0].id]); return rows[0];
 });
}
async function listIssueReservations(orgId,branchId) {
 const [rows]=await pool.execute("SELECT sr.public_id AS reservationPublicId,sr.status AS reservationStatus,r.public_id AS requestPublicId,r.request_number AS requestNumber,r.urgency,bi.public_id AS requestItemPublicId,bi.component_type_code AS componentTypeCode,bi.blood_group AS bloodGroup,bi.requested_units AS requestedUnits,bi.fulfilled_units AS fulfilledUnits,c.public_id AS componentPublicId,c.component_code AS componentCode,c.status AS componentStatus,c.expires_at AS expiresAt FROM stock_reservations sr JOIN blood_request_items bi ON bi.id=sr.request_item_id JOIN blood_requests r ON r.id=bi.blood_request_id JOIN components c ON c.id=sr.component_id WHERE r.fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND r.fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) AND sr.status='ACTIVE' AND r.status IN ('APPROVED','PARTIALLY_FULFILLED') AND NOT EXISTS (SELECT 1 FROM issue_lines il WHERE il.reservation_id=sr.id) ORDER BY r.requested_at,sr.created_at",[orgId,branchId]);return rows;
}
async function listIssues(orgId,branchId) {
 const [rows]=await pool.execute("SELECT i.public_id AS publicId,i.issue_number AS issueNumber,i.status,i.authorization_mode AS authorizationMode,i.authorized_at AS authorizedAt,i.issued_at AS issuedAt,i.created_at AS createdAt,r.request_number AS requestNumber,prep.full_name AS preparedBy,auth.full_name AS authorizedBy,d.public_id AS dispatchPublicId,d.dispatch_number AS dispatchNumber,d.status AS dispatchStatus,d.carrier_reference AS carrierReference,d.dispatched_at AS dispatchedAt FROM blood_issues i JOIN blood_requests r ON r.id=i.blood_request_id LEFT JOIN users prep ON prep.id=i.prepared_by_user_id LEFT JOIN users auth ON auth.id=i.authorized_by_user_id LEFT JOIN dispatches d ON d.blood_issue_id=i.id AND d.status NOT IN ('CANCELLED','RETURNED') WHERE i.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND i.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) ORDER BY i.created_at DESC LIMIT 200",[orgId,branchId]);return rows;
}
async function prepareIssue(orgId,branchId,actorId,input) {
 return tx(async c=>{
  const [reqs]=await c.execute("SELECT id,status FROM blood_requests WHERE public_id=? AND fulfilling_organization_id=(SELECT id FROM organizations WHERE public_id=?) AND fulfilling_branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.requestPublicId,orgId,branchId]);
  const req=reqs[0]; if(!req) throw notFound('REQUEST_NOT_FOUND','Approved request not found.');
  if(!['APPROVED','PARTIALLY_FULFILLED','FULFILLED'].includes(req.status)) throw new HttpError(409,'REQUEST_NOT_APPROVED','Request must be approved before preparing an issue.');
  if(!input.reservationPublicIds.length) throw new HttpError(422,'ISSUE_LINES_REQUIRED','At least one reservation is required.');
  const [reservations]=await c.execute("SELECT sr.id,sr.component_id,sr.request_item_id,sr.status,bi.blood_request_id,bi.component_type_code AS requestedType,bi.blood_group AS requestedGroup,c.status AS componentStatus,c.component_type_code AS componentType,c.blood_group AS componentGroup FROM stock_reservations sr JOIN blood_request_items bi ON bi.id=sr.request_item_id JOIN components c ON c.id=sr.component_id WHERE sr.public_id IN ("+input.reservationPublicIds.map(()=>'?').join(',')+") AND bi.blood_request_id=? FOR UPDATE",[...input.reservationPublicIds,req.id]);
  if(reservations.length!==input.reservationPublicIds.length || reservations.some(x=>x.status!=='ACTIVE'||x.componentStatus!=='RESERVED'||x.requestedType!==x.componentType||(x.requestedGroup&&x.requestedGroup!==x.componentGroup))) throw new HttpError(409,'RESERVATION_NOT_ACTIVE','Every selected reservation must be active, reserved, and match the request item in this request.');
  const [issue]=await c.execute("INSERT INTO blood_issues (public_id,issue_number,blood_request_id,organization_id,branch_id,status,prepared_by_user_id,prepared_at,authorization_mode) VALUES (UUID(),CONCAT('ISS-',DATE_FORMAT(UTC_TIMESTAMP(3),'%Y%m%d%H%i%s'),'-',UPPER(SUBSTRING(REPLACE(UUID(),'-',''),1,8))),?,(SELECT id FROM organizations WHERE public_id=?),(SELECT id FROM blood_bank_branches WHERE public_id=?),'PREPARED',?,UTC_TIMESTAMP(3),NULL)",[req.id,orgId,branchId,actorId]);
  for(const r of reservations) await c.execute("INSERT INTO issue_lines (blood_issue_id,blood_request_id,request_item_id,component_id,reservation_id,status) VALUES (?,?,?,?,?,'ALLOCATED')",[issue.insertId,req.id,r.request_item_id,r.component_id,r.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'ISSUE_PREPARED','BLOOD_ISSUE',(SELECT public_id FROM blood_issues WHERE id=?),'SUCCESS',JSON_OBJECT('lineCount',?,'authorizationMode',NULL))",[actorId,orgId,issue.insertId,reservations.length]);
  const [created]=await c.execute("SELECT public_id FROM blood_issues WHERE id=?",[issue.insertId]);
  return {publicId:created[0].public_id,status:'PREPARED',lineCount:reservations.length};
 });
}
async function authorizeIssue(orgId,branchId,actorId,publicId) {
 return tx(async c=>{
  const [rows]=await c.execute("SELECT id,status,prepared_by_user_id AS preparer FROM blood_issues WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const issue=rows[0];if(!issue)throw notFound('ISSUE_NOT_FOUND','Issue not found.');
  if(issue.status!=='PREPARED')throw new HttpError(409,'ISSUE_NOT_PREPARED','Only a prepared issue can be authorized.');
  if(Number(issue.preparer)===Number(actorId))throw new HttpError(409,'ISSUE_DUAL_CONTROL_REQUIRED','Clinical issue authorization must be performed by a different authorized user.');
  const [lines]=await c.execute("SELECT c.id,rd.decision_mode AS releaseMode FROM issue_lines il JOIN components c ON c.id=il.component_id LEFT JOIN component_release_decisions rd ON rd.component_id=c.id AND rd.id=(SELECT MAX(rdx.id) FROM component_release_decisions rdx WHERE rdx.component_id=c.id) WHERE il.blood_issue_id=? AND (rd.decision_mode IS NULL OR rd.decision_mode<>'CLINICAL' OR EXISTS (SELECT 1 FROM component_blood_group_verifications bgv WHERE bgv.component_id=c.id AND bgv.verification_mode='DEMO')) FOR UPDATE",[issue.id]);
  if(lines.length)throw new HttpError(409,'DEMO_STOCK_NOT_CLINICAL','Clinical issue authorization cannot include demo-released or demo blood-group stock.');
  await c.execute("UPDATE blood_issues SET status='AUTHORIZED',authorization_mode='CLINICAL',authorized_by_user_id=?,authorized_at=UTC_TIMESTAMP(3) WHERE id=?",[actorId,issue.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'ISSUE_CLINICAL_AUTHORIZED','BLOOD_ISSUE',?,'SUCCESS',JSON_OBJECT('authorizationMode','CLINICAL'))",[actorId,orgId,publicId]);
  return {publicId,status:'AUTHORIZED',authorizationMode:'CLINICAL',clinicalAuthorization:true};
 });
}
async function authorizeIssueDemo(orgId,branchId,actorId,publicId) {
 if(!env.demoSuperUserMode)throw new HttpError(403,'DEMO_ISSUE_AUTHORIZATION_DISABLED','Demo issue authorization is available only in Demo Super User mode.');
 return tx(async c=>{
  const [rows]=await c.execute("SELECT i.id,i.status,i.prepared_by_user_id AS preparer FROM blood_issues i WHERE i.public_id=? AND i.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND i.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const issue=rows[0];if(!issue)throw notFound('ISSUE_NOT_FOUND','Issue not found.');
  if(issue.status!=='PREPARED')throw new HttpError(409,'ISSUE_NOT_PREPARED','Only a prepared issue can receive demo authorization.');
  const [roles]=await c.execute("SELECT 1 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND r.code='BLOOD_BANK_SUPER_USER' AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) LIMIT 1",[actorId,orgId,branchId]);
  if(!roles[0])throw new HttpError(403,'DEMO_SUPER_USER_REQUIRED','Only the scoped Blood Bank Super User can authorize a demo issue.');
  const [lines]=await c.execute("SELECT c.id,c.status,sr.status AS reservationStatus,rd.decision_mode AS releaseMode,bgv.verification_mode AS bloodGroupMode FROM issue_lines il JOIN components c ON c.id=il.component_id LEFT JOIN stock_reservations sr ON sr.id=il.reservation_id LEFT JOIN component_release_decisions rd ON rd.component_id=c.id AND rd.id=(SELECT MAX(rdx.id) FROM component_release_decisions rdx WHERE rdx.component_id=c.id) LEFT JOIN component_blood_group_verifications bgv ON bgv.component_id=c.id AND bgv.id=(SELECT MAX(bgx.id) FROM component_blood_group_verifications bgx WHERE bgx.component_id=c.id) WHERE il.blood_issue_id=? FOR UPDATE",[issue.id]);
  if(!lines.length||lines.some(x=>x.status!=='RESERVED'||x.reservationStatus!=='ACTIVE'||x.releaseMode!=='DEMO'||x.bloodGroupMode!=='DEMO'))throw new HttpError(409,'DEMO_ISSUE_STOCK_REQUIRED','Every issue line must contain active reserved demo stock with demo release and demo blood-group entry.');
  await c.execute("UPDATE blood_issues SET status='AUTHORIZED',authorization_mode='DEMO',authorized_by_user_id=?,authorized_at=UTC_TIMESTAMP(3) WHERE id=?",[actorId,issue.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'ISSUE_DEMO_AUTHORIZED','BLOOD_ISSUE',?,'SUCCESS',JSON_OBJECT('authorizationMode','DEMO','clinicalAuthorization',FALSE,'sameUserAsPreparer',?))",[actorId,orgId,publicId,Number(issue.preparer)===Number(actorId)]);
  return {publicId,status:'AUTHORIZED',authorizationMode:'DEMO',clinicalAuthorization:false};
 });
}
async function recordIssue(orgId,branchId,actorId,publicId) {
 return tx(async c=>{
  const [rows]=await c.execute("SELECT id,status FROM blood_issues WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const issue=rows[0];if(!issue)throw notFound('ISSUE_NOT_FOUND','Issue not found.');
  if(issue.status!=='AUTHORIZED')throw new HttpError(409,'ISSUE_NOT_AUTHORIZED','Only an authorized issue can be recorded.');
  const [authMode]=await c.execute('SELECT authorization_mode AS mode FROM blood_issues WHERE id=?',[issue.id]);
  if(!['CLINICAL','DEMO'].includes(authMode[0].mode))throw new HttpError(409,'ISSUE_AUTHORIZATION_MODE_MISSING','The issue has no recognized authorization mode and cannot be recorded.');
  if(authMode[0].mode==='DEMO'&&!env.demoSuperUserMode)throw new HttpError(409,'DEMO_ISSUE_NOT_CLINICAL','A demo-authorized issue cannot be recorded as a clinical issue.');
  const [lines]=await c.execute("SELECT il.id,il.status,il.component_id,il.request_item_id,il.reservation_id,c.status AS componentStatus,sr.status AS reservationStatus FROM issue_lines il JOIN components c ON c.id=il.component_id LEFT JOIN stock_reservations sr ON sr.id=il.reservation_id WHERE il.blood_issue_id=? FOR UPDATE",[issue.id]);
  for(const line of lines){if(line.status!=='ALLOCATED' || line.componentStatus!=='RESERVED' || !line.reservation_id || line.reservationStatus!=='ACTIVE')throw new HttpError(409,'ISSUE_COMPONENT_STATE_INVALID','Every issue line must reference a component with an active reservation.');}
  for(const line of lines){
    await c.execute("UPDATE components SET status='ISSUED' WHERE id=?",[line.component_id]);
    await c.execute("UPDATE stock_reservations SET status='CONSUMED' WHERE id=? AND status='ACTIVE'",[line.reservation_id]);
    await c.execute("UPDATE issue_lines SET status='ISSUED' WHERE id=?",[line.id]);
    await c.execute("UPDATE blood_request_items SET fulfilled_units=LEAST(requested_units,fulfilled_units+1),status=CASE WHEN fulfilled_units+1>=requested_units THEN 'FULFILLED' ELSE 'PARTIALLY_FULFILLED' END WHERE id=?",[line.request_item_id]);
  }
  const [requestRef]=await c.execute("SELECT blood_request_id FROM blood_issues WHERE id=?",[issue.id]);
  await c.execute("UPDATE blood_requests SET status=CASE WHEN NOT EXISTS (SELECT 1 FROM blood_request_items i WHERE i.blood_request_id=? AND i.fulfilled_units<i.requested_units) THEN 'FULFILLED' ELSE 'PARTIALLY_FULFILLED' END WHERE id=?",[requestRef[0].blood_request_id,requestRef[0].blood_request_id]);
  await c.execute("UPDATE blood_issues SET status='ISSUED',issued_by_user_id=?,issued_at=UTC_TIMESTAMP(3) WHERE id=?",[actorId,issue.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'ISSUE_RECORDED','BLOOD_ISSUE',?,'SUCCESS',JSON_OBJECT('authorizationMode',(SELECT authorization_mode FROM blood_issues WHERE id=?),'clinicalAuthorization',?))",[actorId,orgId,publicId,issue.id,authMode[0].mode==='CLINICAL']);
  return {publicId,status:'ISSUED',lineCount:lines.length,authorizationMode:authMode[0].mode};
 });
}
async function createDispatch(orgId,branchId,actorId,input) {
 return tx(async c=>{
  const [issues]=await c.execute("SELECT id,status,authorization_mode AS authorizationMode FROM blood_issues WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[input.issuePublicId,orgId,branchId]);
  if(!issues[0])throw notFound('ISSUE_NOT_FOUND','Issue not found.');
  if(issues[0].authorizationMode==='DEMO'&&!env.demoSuperUserMode)throw new HttpError(409,'DEMO_ISSUE_NOT_CLINICAL','A demo-authorized issue cannot enter a clinical dispatch workflow.');
  const [existing]=await c.execute("SELECT id FROM dispatches WHERE blood_issue_id=? AND status NOT IN ('CANCELLED','RETURNED') LIMIT 1 FOR UPDATE",[issues[0].id]);
  if(existing[0])throw new HttpError(409,'DISPATCH_ALREADY_EXISTS','An active dispatch already exists for this issue.');
  if(issues[0].status!=='ISSUED')throw new HttpError(409,'ISSUE_NOT_ISSUED','Only an issued order can be dispatched.');
  const [r]=await c.execute("INSERT INTO dispatches (public_id,blood_issue_id,dispatch_number,carrier_reference,dispatched_by_user_id,status,prepared_by_user_id,prepared_at) VALUES (UUID(),?,CONCAT('DSP-',DATE_FORMAT(UTC_TIMESTAMP(3),'%Y%m%d%H%i%s'),'-',UPPER(SUBSTRING(REPLACE(UUID(),'-',''),1,8))),?,NULL,'PREPARED',?,UTC_TIMESTAMP(3))",[issues[0].id,input.carrierReference||null,actorId]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'DISPATCH_PREPARED','DISPATCH',(SELECT public_id FROM dispatches WHERE id=?),'SUCCESS',JSON_OBJECT('issuePublicId',?))",[actorId,orgId,r.insertId,input.issuePublicId]);
  const [rows]=await c.execute("SELECT public_id AS publicId,dispatch_number AS dispatchNumber,status FROM dispatches WHERE id=?",[r.insertId]);return rows[0];
 });
}
async function updateDispatch(orgId,branchId,publicId,actorId,input) {
 return tx(async c=>{
  const [rows]=await c.execute("SELECT d.id,d.status,i.authorization_mode AS authorizationMode FROM dispatches d JOIN blood_issues i ON i.id=d.blood_issue_id WHERE d.public_id=? AND i.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND i.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const d=rows[0];if(!d)throw notFound('DISPATCH_NOT_FOUND','Dispatch not found.');
  if(d.authorizationMode==='DEMO'&&!env.demoSuperUserMode)throw new HttpError(409,'DEMO_DISPATCH_NOT_CLINICAL','A demo dispatch cannot enter the clinical dispatch workflow.');
  if(input.status==='DISPATCHED' && d.status==='PREPARED') await c.execute("UPDATE dispatches SET status='DISPATCHED',dispatched_by_user_id=?,dispatched_at=UTC_TIMESTAMP(3) WHERE id=?",[actorId,d.id]);
  else if(input.status==='IN_TRANSIT' && d.status==='DISPATCHED') await c.execute("UPDATE dispatches SET status='IN_TRANSIT' WHERE id=?",[d.id]);
  else throw new HttpError(409,'INVALID_DISPATCH_TRANSITION','The requested dispatch transition is not allowed.');
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'DISPATCH_STATUS_UPDATED','DISPATCH',?,'SUCCESS',JSON_OBJECT('status',?))",[actorId,orgId,publicId,input.status]);
  return {publicId,status:input.status,actorId};
 });
}
async function listHospitalDeliveries(hospitalOrgPublicId) {
 const [rows]=await pool.execute("SELECT d.public_id AS publicId,d.dispatch_number AS dispatchNumber,d.status,d.carrier_reference AS carrierReference,d.dispatched_at AS dispatchedAt,r.public_id AS requestPublicId,r.request_number AS requestNumber,o.display_name AS fulfillingBloodBank,i.authorization_mode AS authorizationMode,dc.received_by_name AS receivedByName,dc.received_at AS receivedAt,dc.condition_code AS conditionCode,dc.notes AS deliveryNotes FROM dispatches d JOIN blood_issues i ON i.id=d.blood_issue_id JOIN blood_requests r ON r.id=i.blood_request_id LEFT JOIN organizations o ON o.id=i.organization_id LEFT JOIN delivery_confirmations dc ON dc.dispatch_id=d.id WHERE r.requesting_organization_id=(SELECT id FROM organizations WHERE public_id=?) ORDER BY COALESCE(dc.received_at,d.dispatched_at) DESC,d.id DESC LIMIT 200",[hospitalOrgPublicId]);return rows;
}
async function confirmDelivery(hospitalOrgPublicId,publicId,actorId,input) {
 return tx(async c=>{
  const [rows]=await c.execute("SELECT d.id,d.status,i.authorization_mode AS authorizationMode FROM dispatches d JOIN blood_issues i ON i.id=d.blood_issue_id JOIN blood_requests r ON r.id=i.blood_request_id WHERE d.public_id=? AND r.requesting_organization_id=(SELECT id FROM organizations WHERE public_id=?) FOR UPDATE",[publicId,hospitalOrgPublicId]);
  const d=rows[0];if(!d)throw notFound('DISPATCH_NOT_FOUND','Dispatch not found.');
  if(!['DISPATCHED','IN_TRANSIT'].includes(d.status))throw new HttpError(409,'DISPATCH_NOT_DELIVERABLE','Dispatch is not awaiting delivery confirmation.');
  await c.execute("INSERT INTO delivery_confirmations (dispatch_id,received_by_name,received_by_user_id,received_at,condition_code,notes) VALUES (?,?,?,UTC_TIMESTAMP(3),?,?)",[d.id,input.receivedByName,input.receivedByUserId||actorId,input.conditionCode,input.notes||null]);
  await c.execute("UPDATE dispatches SET status='DELIVERED' WHERE id=?",[d.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'DELIVERY_CONFIRMED','DISPATCH',?,'SUCCESS',JSON_OBJECT('conditionCode',?,'authorizationMode',?,'clinicalAuthorization',FALSE,'receivedByName',?))",[actorId,hospitalOrgPublicId,publicId,input.conditionCode,d.authorizationMode,input.receivedByName]);
  return {publicId,status:'DELIVERED',authorizationMode:d.authorizationMode,clinicalAuthorization:false};
 });
}
async function confirmDeliveryDemo(orgId,branchId,actorId,publicId,input) {
 if(!env.demoSuperUserMode)throw new HttpError(403,'DEMO_DELIVERY_DISABLED','Demo delivery confirmation is available only in Demo Super User mode.');
 return tx(async c=>{
  const [rows]=await c.execute("SELECT d.id,d.status,i.authorization_mode AS authorizationMode FROM dispatches d JOIN blood_issues i ON i.id=d.blood_issue_id WHERE d.public_id=? AND i.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND i.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  const d=rows[0];if(!d)throw notFound('DISPATCH_NOT_FOUND','Dispatch not found.');
  if(d.authorizationMode!=='DEMO')throw new HttpError(409,'DEMO_DELIVERY_REQUIRES_DEMO_ISSUE','Only a DEMO issue can use simulated delivery confirmation.');
  if(!['DISPATCHED','IN_TRANSIT'].includes(d.status))throw new HttpError(409,'DISPATCH_NOT_DELIVERABLE','Dispatch is not awaiting delivery confirmation.');
  const [roles]=await c.execute("SELECT 1 FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND r.code='BLOOD_BANK_SUPER_USER' AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) LIMIT 1",[actorId,orgId,branchId]);
  if(!roles[0])throw new HttpError(403,'DEMO_SUPER_USER_REQUIRED','Only the scoped Blood Bank Super User can confirm a simulated delivery.');
  await c.execute("INSERT INTO delivery_confirmations (dispatch_id,received_by_name,received_by_user_id,received_at,condition_code,notes) VALUES (?,?,?,UTC_TIMESTAMP(3),?,?)",[d.id,input.receivedByName,actorId,input.conditionCode,input.notes||null]);
  await c.execute("UPDATE dispatches SET status='DELIVERED' WHERE id=?",[d.id]);
  await c.execute("INSERT INTO audit_logs (public_id,actor_user_id,organization_id,action_code,resource_type,resource_public_id,result,metadata) VALUES (UUID(),?,(SELECT id FROM organizations WHERE public_id=?),'DEMO_DELIVERY_CONFIRMED','DISPATCH',?,'SUCCESS',JSON_OBJECT('conditionCode',?,'authorizationMode','DEMO','clinicalAuthorization',FALSE,'receivedByName',?))",[actorId,orgId,publicId,input.conditionCode,input.receivedByName]);
  return {publicId,status:'DELIVERED',authorizationMode:'DEMO',clinicalAuthorization:false};
 });
}
async function recordComponentTest(orgId,branchId,actorId,publicId,input) {
 return tx(async c=>{
  const [cs]=await c.execute("SELECT id,status FROM components WHERE public_id=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[publicId,orgId,branchId]);
  if(!cs[0])throw notFound('COMPONENT_NOT_FOUND','Component not found.');
  if(cs[0].status!=='QUARANTINED')throw new HttpError(409,'COMPONENT_NOT_QUARANTINED','Tests can only be recorded while the component is quarantined.');
  const [catalog]=await c.execute("SELECT test_code,protocol_version FROM lab_test_catalog WHERE test_code=? AND organization_id=(SELECT id FROM organizations WHERE public_id=?) AND catalogue_kind='REAL' AND status='ACTIVE' AND active_from<=CURRENT_DATE() AND (active_to IS NULL OR active_to>=CURRENT_DATE()) AND (?=TRUE OR approval_mode<>'DEMO')",[input.testCode,orgId,env.demoSuperUserMode]);
  if(!catalog[0])throw notFound('TEST_CATALOG_NOT_ACTIVE','The test is not in the active approved catalogue.');
  const [r]=await c.execute("INSERT INTO component_test_results (public_id,component_id,test_code,result_code,result_details,performed_at,performed_by_user_id,protocol_version) VALUES (UUID(),?,?,?,CAST(? AS JSON),UTC_TIMESTAMP(3),?,?)",[cs[0].id,input.testCode,input.resultCode,input.details?JSON.stringify(input.details):null,actorId,input.protocolVersion||catalog[0].protocol_version]);
  const [created]=await c.execute("SELECT public_id FROM component_test_results WHERE id=?",[r.insertId]);
  return {publicId:created[0].public_id,componentPublicId:publicId,testCode:input.testCode,resultCode:input.resultCode,status:'AWAITING_REVIEW'};
 });
}
async function reviewComponentTest(orgId,branchId,actorId,publicId,resultPublicId,input) {
 return tx(async c=>{
  const [rows]=await c.execute("SELECT tr.id,tr.performed_by_user_id AS performer,tr.reviewed_by_user_id FROM component_test_results tr JOIN components cp ON cp.id=tr.component_id WHERE tr.public_id=? AND cp.public_id=? AND cp.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND cp.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) FOR UPDATE",[resultPublicId,publicId,orgId,branchId]);
  const result=rows[0];if(!result)throw notFound('COMPONENT_TEST_RESULT_NOT_FOUND','Component test result not found.');
  if(result.reviewed_by_user_id)throw new HttpError(409,'TEST_ALREADY_REVIEWED','This test result has already been reviewed.');
  const [reviewerRoles]=await c.execute("SELECT r.code FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id WHERE ura.user_id=? AND ura.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND ura.revoked_at IS NULL AND r.is_active=TRUE AND (r.code='MEDICAL_OFFICER' OR (?=TRUE AND r.code='BLOOD_BANK_SUPER_USER')) AND (ura.branch_id IS NULL OR ura.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?)) ORDER BY CASE r.code WHEN 'BLOOD_BANK_SUPER_USER' THEN 1 WHEN 'MEDICAL_OFFICER' THEN 2 ELSE 3 END LIMIT 1",[actorId,orgId,env.demoSuperUserMode,branchId]);
  if(!reviewerRoles[0])throw new HttpError(403,'LAB_REVIEW_ROLE_REQUIRED','Only an authorized Medical Officer or non-production Blood Bank Super User may review component test results.');
  const isDemoReview=env.demoSuperUserMode && reviewerRoles[0].code==='BLOOD_BANK_SUPER_USER';
  if(Number(result.performer)===Number(actorId) && !isDemoReview)throw new HttpError(409,'SELF_REVIEW_NOT_ALLOWED','A component test result must be reviewed by a different authorized person outside Demo Super User mode.');
  await c.execute("UPDATE component_test_results SET reviewed_by_user_id=?,reviewed_by_role_code=?,review_mode=?,reviewed_at=UTC_TIMESTAMP(3),review_decision=? WHERE id=?",[actorId,reviewerRoles[0].code,isDemoReview?'DEMO':'INDEPENDENT',input.accepted?'ACCEPT':'REJECT',result.id]);
  return {publicId:resultPublicId,reviewed:true,reviewMode:isDemoReview?'DEMO':'INDEPENDENT',reviewedByRoleCode:reviewerRoles[0].code,decision:input.accepted?'ACCEPTED':'REJECTED',notes:input.notes||null};
 });
}
async function assignFulfilment(publicId,branchId,orgId,actorId) {
 return tx(async c=>{
  const [target]=await c.execute("SELECT o.id AS organizationId,b.id AS branchId FROM organizations o JOIN blood_banks bb ON bb.organization_id=o.id JOIN blood_bank_branches b ON b.organization_id=o.id WHERE o.public_id=? AND b.public_id=? AND o.organization_type='BLOOD_BANK' AND o.status='ACTIVE' AND b.status='ACTIVE'",[orgId,branchId]);
  if(!target[0])throw notFound('ACTIVE_BLOOD_BANK_BRANCH_NOT_FOUND','An active blood-bank branch was not found.');
  const [rows]=await c.execute("SELECT id,status FROM blood_requests WHERE public_id=? FOR UPDATE",[publicId]);
  if(!rows[0])throw notFound('REQUEST_NOT_FOUND','Blood request not found.');
  if(!['SUBMITTED','UNDER_REVIEW'].includes(rows[0].status))throw new HttpError(409,'REQUEST_NOT_ASSIGNABLE','This request cannot be assigned in its current state.');
  await c.execute("UPDATE blood_requests SET fulfilling_organization_id=?,fulfilling_branch_id=?,status='UNDER_REVIEW' WHERE id=?",[target[0].organizationId,target[0].branchId,rows[0].id]);
  await c.execute("INSERT INTO request_status_history (blood_request_id,from_status,to_status,changed_by_user_id,reason) VALUES (?,?,'UNDER_REVIEW',?,'Assigned to fulfilling blood bank branch')",[rows[0].id,rows[0].status,actorId]);
  return {publicId,status:'UNDER_REVIEW',fulfillingOrganizationPublicId:orgId,fulfillingBranchPublicId:branchId};
 });
}
async function listComponentTests(orgId,branchId,publicId) {
 const [rows]=await pool.execute("SELECT tr.public_id AS publicId,tr.test_code AS testCode,tr.result_code AS resultCode,tr.result_details AS details,tr.performed_at AS performedAt,tr.performed_by_user_id AS performedBy,tr.reviewed_by_user_id AS reviewedBy,reviewer.full_name AS reviewedByName,tr.reviewed_at AS reviewedAt,tr.review_decision AS reviewDecision,tr.review_mode AS reviewMode,tr.reviewed_by_role_code AS reviewedByRoleCode,tr.protocol_version AS protocolVersion FROM component_test_results tr JOIN components c ON c.id=tr.component_id LEFT JOIN users reviewer ON reviewer.id=tr.reviewed_by_user_id WHERE c.public_id=? AND c.organization_id=(SELECT id FROM organizations WHERE public_id=?) AND c.branch_id=(SELECT id FROM blood_bank_branches WHERE public_id=?) ORDER BY tr.performed_at",[publicId,orgId,branchId]);return rows;
}
module.exports = { createRequest,listOwnRequests,listHospitalRequests,listUnassignedRequests,listRequestQueue,getRequestItems,assignRequest,reviewAllocation,reviewAllocationDemo,assignFulfilment,reserveComponent,listInventory,listInventoryLocations,createLocation,moveComponent,listSamples,listEligibleLabUnits,listSampleTests,createSample,listTestCatalog,listCatalogueEntries,createCatalogueEntry,updateCatalogueEntry,submitCatalogueEntry,approveCatalogueEntry,retireCatalogueEntry,recordTest,reviewTest,listComponents,listComponentTests,listComponentProcessableUnits,createComponent,verifyComponentBloodGroupDemo,recordComponentTest,reviewComponentTest,releaseComponent,listIssueReservations,listIssues,prepareIssue,authorizeIssue,authorizeIssueDemo,recordIssue,createDispatch,updateDispatch,listHospitalDeliveries,confirmDelivery,confirmDeliveryDemo };
