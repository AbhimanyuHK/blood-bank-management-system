'use strict';
const {slotCreateSchema,appointmentCreateSchema,statusSchema,assessmentSchema}=require('../../src/modules/appointments/appointment.schemas');
const {collectionSchema}=require('../../src/modules/donations/donation.schemas');
const slot='b9b4f3f1-3b6b-4c12-8d8b-0e5f90a5a010';
const donor='a9b4f3f1-3b6b-4c12-8d8b-0e5f90a5a011';
describe('donor appointment and collection schemas',()=>{
 test('accepts a future slot with bounded capacity',()=>{
  const startsAt=new Date(Date.now()+86400000).toISOString();
  const endsAt=new Date(Date.now()+90000000).toISOString();
  expect(slotCreateSchema.safeParse({startsAt,endsAt,capacity:10}).success).toBe(true);
 });
 test('rejects invalid duration and excessive capacity',()=>{
  const startsAt=new Date(Date.now()+86400000).toISOString();
  expect(slotCreateSchema.safeParse({startsAt,endsAt:startsAt,capacity:101}).success).toBe(false);
 });
 test('validates donor booking slot UUID',()=>{
  expect(appointmentCreateSchema.safeParse({slotPublicId:slot}).success).toBe(true);
  expect(appointmentCreateSchema.safeParse({slotPublicId:'bad'}).success).toBe(false);
 });
 test('requires a reason for rejected/cancelled/no-show status',()=>{
  expect(statusSchema.safeParse({status:'CONFIRMED'}).success).toBe(true);
  expect(statusSchema.safeParse({status:'REJECTED'}).success).toBe(false);
  expect(statusSchema.safeParse({status:'REJECTED',reason:'Duplicate'}).success).toBe(true);
 });
 test('requires an assessment protocol version',()=>{
  expect(assessmentSchema.safeParse({outcome:'ELIGIBLE',protocolVersion:'BB-2026.1'}).success).toBe(true);
  expect(assessmentSchema.safeParse({outcome:'ELIGIBLE',protocolVersion:''}).success).toBe(false);
 });
 test('requires traceable donor, appointment, donation and unit identifiers',()=>{
  expect(collectionSchema.safeParse({donorPublicId:donor,appointmentPublicId:slot,donationCode:'DON-001',unitCode:'UNIT-001'}).success).toBe(true);
  expect(collectionSchema.safeParse({donorPublicId:donor,appointmentPublicId:slot,donationCode:'DON-001',unitCode:''}).success).toBe(false);
 });
});
