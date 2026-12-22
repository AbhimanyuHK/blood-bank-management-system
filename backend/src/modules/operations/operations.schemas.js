'use strict';
const { z } = require('zod');
const uuid = z.string().uuid();
const requestItem = z.object({
  componentTypeCode:z.string().trim().min(1).max(40),
  bloodGroup:z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']).optional(),
  rhType:z.string().max(10).optional(),
  requestedUnits:z.number().int().min(1).max(50),
  requiredBy:z.string().datetime().optional(),
  specialRequirements:z.string().max(500).optional()
});
const requestCreate = z.object({
  channel:z.enum(['PUBLIC','HOSPITAL']).default('PUBLIC'),
  fulfillingBranchPublicId:uuid.optional(),
  patientReference:z.string().max(100).optional(),
  urgency:z.enum(['ROUTINE','URGENT','EMERGENCY']).default('ROUTINE'),
  clinicalContext:z.string().max(500).optional(),
  requiredBy:z.string().datetime().optional(),
  items:z.array(requestItem).min(1).max(10)
});
const review = z.object({decision:z.enum(['APPROVE','REJECT','HOLD','REQUEST_INFORMATION']),notes:z.string().max(1000).optional(),policyVersion:z.string().max(40).optional()});
const allocationReview = z.object({decision:z.enum(['APPROVE','REJECT']),notes:z.string().max(1000).optional(),policyVersion:z.string().min(1).max(40)});
const reserve = z.object({requestItemPublicId:uuid,componentPublicId:uuid,expiresAt:z.string().datetime().optional()});
const location = z.object({code:z.string().trim().min(1).max(40),name:z.string().trim().min(1).max(120),type:z.enum(['STORAGE','QUARANTINE','PROCESSING','DISPATCH','OTHER'])});
const move = z.object({componentPublicId:uuid,locationPublicId:uuid,reason:z.string().max(500).optional()});
const sample = z.object({unitPublicId:uuid,sampleCode:z.string().trim().min(1).max(80)});
const testRun = z.object({testCode:z.string().min(1).max(50),runReference:z.string().min(1).max(80),resultCode:z.string().min(1).max(40),resultSummary:z.string().max(500).optional(),instrumentReference:z.string().max(100).optional()});
const testReview = z.object({accepted:z.boolean(),notes:z.string().max(1000).optional()});
const catalogueEntry = z.object({
 testCode:z.string().trim().regex(/^[A-Z0-9_-]{2,50}$/),
 name:z.string().trim().min(3).max(120),
 description:z.string().trim().max(1000).optional(),
 isRequired:z.boolean().default(false),
 activeFrom:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 activeTo:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 protocolVersion:z.string().trim().min(1).max(40)
});
const catalogueApproval = z.object({approvalReference:z.string().trim().min(3).max(120)});
const componentTest = z.object({testCode:z.string().min(1).max(50),resultCode:z.string().min(1).max(40),details:z.record(z.string(),z.unknown()).optional(),protocolVersion:z.string().max(40).optional()});
const demoBloodGroupVerification = z.object({bloodGroup:z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']),evidenceReference:z.string().trim().min(3).max(120),notes:z.string().trim().max(500).optional()});
const component = z.object({unitPublicId:uuid,componentCode:z.string().min(1).max(80),componentTypeCode:z.string().min(1).max(40),volumeMl:z.number().positive().max(10000).optional(),expiresAt:z.string().datetime().optional()});
const release = z.object({componentPublicId:uuid,reason:z.string().min(1).max(500),protocolVersion:z.string().min(1).max(40)});
const prepareIssue = z.object({requestPublicId:uuid,reservationPublicIds:z.array(uuid).min(1).max(50)});
const dispatch = z.object({issuePublicId:uuid,carrierReference:z.string().max(120).optional()});
const dispatchStatus = z.object({status:z.enum(['DISPATCHED','IN_TRANSIT'])});
const delivery = z.object({receivedByName:z.string().min(1).max(160),conditionCode:z.string().min(1).max(40),notes:z.string().max(1000).optional()});
module.exports = {requestCreate,review,allocationReview,reserve,location,move,sample,testRun,testReview,catalogueEntry,catalogueApproval,component,componentTest,demoBloodGroupVerification,release,prepareIssue,dispatch,dispatchStatus,delivery};
