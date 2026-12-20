'use strict';
jest.mock('../../src/database/pool',()=>({pingDatabase:jest.fn(),pool:{execute:jest.fn(),getConnection:jest.fn(),end:jest.fn()}}));
const request=require('supertest');
const {app}=require('../../src/app');
describe('donor workflow route authentication',()=>{
 test.each([['get','/api/v1/appointments/slots'],['post','/api/v1/appointments/me'],['get','/api/v1/appointments/me'],['post','/api/v1/donations']])('%s %s requires authentication',async(method,path)=>{
  const response=await request(app)[method](path).send({});
  expect(response.status).toBe(401);
  expect(response.body.error.code).toBe('UNAUTHENTICATED');
 });
});
