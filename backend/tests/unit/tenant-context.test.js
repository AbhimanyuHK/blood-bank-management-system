'use strict';
const {matchOrganizationContext,matchBranchPathContext}=require('../../src/middleware/organization-context');
describe('tenant context guards',()=>{
 const makeReq=(headers,params)=>({get:name=>headers[name.toLowerCase()]||null,params});
 test('rejects a path organization that differs from the selected organization',()=>{
  const next=jest.fn();
  matchOrganizationContext(makeReq({'x-organization-id':'11111111-1111-4111-8111-111111111111'},{publicId:'22222222-2222-4222-8222-222222222222'}),{},next);
  expect(next).toHaveBeenCalledWith(expect.objectContaining({code:'ORGANIZATION_CONTEXT_MISMATCH',status:403}));
 });
 test('accepts matching organization context',()=>{
  const next=jest.fn();
  const id='11111111-1111-4111-8111-111111111111';
  matchOrganizationContext(makeReq({'x-organization-id':id},{publicId:id}),{},next);
  expect(next).toHaveBeenCalledWith();
 });
 test('rejects a branch header that differs from the branch resource path',()=>{
  const next=jest.fn();
  matchBranchPathContext(makeReq({'x-branch-id':'11111111-1111-4111-8111-111111111111'},{branchPublicId:'22222222-2222-4222-8222-222222222222'}),{},next);
  expect(next).toHaveBeenCalledWith(expect.objectContaining({code:'BRANCH_CONTEXT_MISMATCH',status:403}));
 });
});
