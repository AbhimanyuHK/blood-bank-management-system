'use strict';
const {organizationCreateSchema,branchCreateSchema,membershipCreateSchema,membershipStatusSchema,roleAssignmentSchema,departmentCreateSchema}=require('../../src/modules/organizations/organization.schemas');
const {donorCreateSchema,donorUpdateSchema}=require('../../src/modules/donors/donor.schemas');
describe('core business request schemas',()=>{
 test('accepts a blood bank organization profile',()=>{
  expect(organizationCreateSchema.safeParse({organizationType:'BLOOD_BANK',legalName:'Example Blood Bank Ltd',displayName:'Example Blood Bank',countryCode:'IN'}).success).toBe(true);
 });
 test('rejects unsupported organization types',()=>{
  expect(organizationCreateSchema.safeParse({organizationType:'CLINIC',legalName:'Example Clinic',displayName:'Clinic'}).success).toBe(false);
 });
 test('validates branch identity and contact data',()=>{
  expect(branchCreateSchema.safeParse({branchCode:'BLR-01',name:'Bengaluru Central',countryCode:'IN'}).success).toBe(true);
  expect(branchCreateSchema.safeParse({branchCode:'',name:'X'}).success).toBe(false);
 });
 test('requires a UUID for membership creation',()=>{
  expect(membershipCreateSchema.safeParse({userPublicId:'b9b4f3f1-3b6b-4c12-8d8b-0e5f90a5a010'}).success).toBe(true);
  expect(membershipCreateSchema.safeParse({userPublicId:'42'}).success).toBe(false);
 });
 test('restricts membership lifecycle values',()=>{
  expect(membershipStatusSchema.safeParse({status:'ACTIVE'}).success).toBe(true);
  expect(membershipStatusSchema.safeParse({status:'DELETED'}).success).toBe(false);
 });
 test('validates role assignment branch UUIDs',()=>{
  expect(roleAssignmentSchema.safeParse({userPublicId:'b9b4f3f1-3b6b-4c12-8d8b-0e5f90a5a010',roleCode:'DONOR_COORDINATOR'}).success).toBe(true);
 });
 test('validates hospital department data',()=>{
  expect(departmentCreateSchema.safeParse({departmentCode:'ER',name:'Emergency'}).success).toBe(true);
 });
 test('accepts a donor profile without asserting clinical eligibility',()=>{
  const parsed=donorCreateSchema.parse({bloodGroup:'O+',preferredContactMethod:'SMS'});
  expect(parsed.bloodGroup).toBe('O+');
 });
 test('does not permit donor self-service updates to blood group or donor status',()=>{
  expect(donorUpdateSchema.safeParse({preferredContactMethod:'PHONE'}).success).toBe(true);
  expect(donorUpdateSchema.safeParse({bloodGroup:'AB+'}).success).toBe(false);
  expect(donorUpdateSchema.safeParse({donorStatus:'ACTIVE'}).success).toBe(false);
 });
});
