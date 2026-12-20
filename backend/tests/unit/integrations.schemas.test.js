'use strict';
const schemas=require('../../src/modules/integrations/integrations.schemas');
describe('integration client schemas',()=>{
 test('requires a name and at least one allowed scope',()=>{
  expect(schemas.createClient.safeParse({clientName:'Hospital ERP',scopes:['blood_request.submit']}).success).toBe(true);
  expect(schemas.createClient.safeParse({clientName:'X',scopes:[]}).success).toBe(false);
 });
 test('rejects scopes outside the explicit integration allow-list',()=>{
  expect(schemas.createClient.safeParse({clientName:'Hospital ERP',scopes:['platform.organizations.manage']}).success).toBe(false);
 });
 test('production credentials cannot be self-created through this onboarding endpoint',()=>{
  expect(schemas.createClient.safeParse({clientName:'Hospital ERP',environment:'PRODUCTION',scopes:['blood_request.submit']}).success).toBe(false);
 });
});
