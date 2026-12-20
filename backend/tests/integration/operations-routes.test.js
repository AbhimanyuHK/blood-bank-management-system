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
 test('branch inventory cannot be accessed without an authenticated context',async()=>{
  const response=await request(app).get('/api/v1/operations/inventory');
  expect(response.status).toBe(401);
 });
});
