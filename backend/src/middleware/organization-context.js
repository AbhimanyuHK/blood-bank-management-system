'use strict';
const {HttpError}=require('../utils/http-error');
function matchOrganizationContext(req,res,next){const selected=req.get('x-organization-id');if(!selected||selected!==req.params.publicId)return next(new HttpError(403,'ORGANIZATION_CONTEXT_MISMATCH','X-Organization-Id must match the organization in the resource path.'));next();}
function matchBranchPathContext(req,res,next){const selected=req.get('x-branch-id');if(selected&&selected!==req.params.branchPublicId)return next(new HttpError(403,'BRANCH_CONTEXT_MISMATCH','X-Branch-Id must match the branch in the resource path.'));next();}
module.exports={matchOrganizationContext,matchBranchPathContext};
