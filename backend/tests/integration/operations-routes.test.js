'use strict';
const request=require('supertest');
const {app}=require('../../src/app');
describe('operations route authentication boundary',()=>{
 test('personal request list requires an authenticated user',async()=>{
  const response=await request(app).get('/api/v1/operations/requests/me');
  expect(response.status).toBe(401);
 });
 test('ERP integration endpoints require client credentials',async()=>{
  const response=await request(app).post('/api/v1/integrations/v1/blood-requests').send({channel:'HOSPITAL',items:[]});
  expect(response.status).toBe(401);
 });
 test('component processing queues require an authenticated branch-scoped processor',async()=>{
  const response=await request(app).get('/api/v1/operations/components/processable-units');
  expect(response.status).toBe(401);
 });
 test('component release requires an authenticated branch-scoped reviewer',async()=>{
  const response=await request(app).post('/api/v1/operations/components/release').send({componentPublicId:'00000000-0000-4000-8000-000000000001',reason:'test',protocolVersion:'v1'});
  expect(response.status).toBe(401);
 });
 test('branch inventory cannot be accessed without an authenticated context',async()=>{
  const response=await request(app).get('/api/v1/operations/inventory');
  expect(response.status).toBe(401);
 });
 test('issue reservation queue requires authenticated branch-scoped access',async()=>{
  const response=await request(app).get('/api/v1/operations/issues/reservations');
  expect(response.status).toBe(401);
 });
 test('demo issue authorization requires an authenticated branch-scoped user',async()=>{
  const response=await request(app).post('/api/v1/operations/issues/00000000-0000-4000-8000-000000000001/demo-authorize');
  expect(response.status).toBe(401);
 });
 test('hospital delivery queue requires an authenticated hospital member',async()=>{
  const response=await request(app).get('/api/v1/operations/deliveries/hospital');
  expect(response.status).toBe(401);
 });
 test('delivery confirmation requires an authenticated hospital receiver',async()=>{
  const response=await request(app).post('/api/v1/operations/dispatches/00000000-0000-4000-8000-000000000001/delivery').send({receivedByName:'Test Receiver',conditionCode:'RECEIVED_IN_GOOD_CONDITION'});
  expect(response.status).toBe(401);
 });
 test('demo delivery confirmation requires an authenticated branch-scoped user',async()=>{
  const response=await request(app).post('/api/v1/operations/dispatches/00000000-0000-4000-8000-000000000001/demo-delivery').send({receivedByName:'Demo Receiver',conditionCode:'RECEIVED_IN_GOOD_CONDITION'});
  expect(response.status).toBe(401);
 });
});
