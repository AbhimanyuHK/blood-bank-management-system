'use strict';
const schemas=require('../../src/modules/operations/operations.schemas');
describe('operations schemas',()=>{
 test('requires request items and positive unit counts',()=>{
  expect(schemas.requestCreate.safeParse({channel:'PUBLIC',items:[]}).success).toBe(false);
  expect(schemas.requestCreate.safeParse({channel:'PUBLIC',items:[{componentTypeCode:'RBC',requestedUnits:1}]}).success).toBe(true);
  expect(schemas.requestCreate.safeParse({channel:'PUBLIC',items:[{componentTypeCode:'RBC',requestedUnits:0}]}).success).toBe(false);
 });
 test('validates branch public UUID when a target branch is supplied',()=>{
  expect(schemas.requestCreate.safeParse({channel:'PUBLIC',fulfillingBranchPublicId:'00000000-0000-4000-8000-000000000001',items:[{componentTypeCode:'RBC',requestedUnits:1}]}).success).toBe(true);
  expect(schemas.requestCreate.safeParse({channel:'PUBLIC',fulfillingBranchPublicId:'not-a-uuid',items:[{componentTypeCode:'RBC',requestedUnits:1}]}).success).toBe(false);
 });
 test('accepts only known inventory location types',()=>{
  expect(schemas.location.safeParse({code:'Q1',name:'Quarantine',type:'QUARANTINE'}).success).toBe(true);
  expect(schemas.location.safeParse({code:'Q1',name:'Quarantine',type:'WARD'}).success).toBe(false);
 });
 test('requires UUID references for reservations',()=>{
  expect(schemas.reserve.safeParse({requestItemPublicId:'not-a-uuid',componentPublicId:'not-a-uuid'}).success).toBe(false);
 });
 test('clinical allocation review requires an explicit policy version',()=>{
  expect(schemas.allocationReview.safeParse({decision:'APPROVE',policyVersion:'BB-POLICY-1'}).success).toBe(true);
  expect(schemas.allocationReview.safeParse({decision:'APPROVE'}).success).toBe(false);
 });
 test('laboratory catalogue drafts require controlled identifiers and effective dates',()=>{
  const valid={testCode:'LOCAL_SCREEN_01',name:'Approved local screening test',isRequired:true,activeFrom:'2026-12-22',protocolVersion:'SOP-2026-04'};
  expect(schemas.catalogueEntry.safeParse(valid).success).toBe(true);
  expect(schemas.catalogueEntry.safeParse({...valid,testCode:'bad code'}).success).toBe(false);
  expect(schemas.catalogueEntry.safeParse({...valid,activeFrom:'not-a-date'}).success).toBe(false);
 });
 test('catalogue approval requires an auditable approval reference',()=>{
  expect(schemas.catalogueApproval.safeParse({approvalReference:'QMS-DOC-2026-004'}).success).toBe(true);
  expect(schemas.catalogueApproval.safeParse({approvalReference:''}).success).toBe(false);
 });
 test('release decisions require protocol version and reason',()=>{
  expect(schemas.release.safeParse({componentPublicId:'00000000-0000-4000-8000-000000000001',reason:'approved',protocolVersion:'v1'}).success).toBe(true);
 });
});
