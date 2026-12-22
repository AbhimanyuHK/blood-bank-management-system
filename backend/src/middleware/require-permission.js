'use strict';
const {pool}=require('../database/pool');
const {HttpError}=require('../utils/http-error');
const {env}=require('../config/env');
function requirePermission(permissionCode,options={}){
 return async(req,res,next)=>{
  try{
   const organizationPublicId=req.get('x-organization-id')||null;
   const branchPublicId=req.get('x-branch-id')||null;
   const [rows]=await pool.execute(`SELECT 1
    FROM user_role_assignments ura
    JOIN roles r ON r.id=ura.role_id AND r.is_active=TRUE
    JOIN role_permissions rp ON rp.role_id=r.id
    JOIN permissions p ON p.id=rp.permission_id
    LEFT JOIN organizations o ON o.id=ura.organization_id
    LEFT JOIN organization_memberships om ON om.organization_id=ura.organization_id AND om.user_id=ura.user_id AND om.membership_status='ACTIVE'
    LEFT JOIN blood_bank_branches assigned_branch ON assigned_branch.id=ura.branch_id AND assigned_branch.organization_id=ura.organization_id AND assigned_branch.status='ACTIVE'
    LEFT JOIN blood_bank_branches requested_branch ON requested_branch.public_id=? AND requested_branch.organization_id=o.id AND requested_branch.status='ACTIVE'
    WHERE ura.user_id=? AND ura.revoked_at IS NULL AND p.code=?
      AND ((r.scope_type='PLATFORM' AND ura.organization_id IS NULL AND ura.branch_id IS NULL)
       OR (r.scope_type='ORGANIZATION' AND ? IS NOT NULL AND o.public_id=? AND o.status='ACTIVE' AND om.id IS NOT NULL
           AND (ura.branch_id IS NULL OR (? IS NOT NULL AND assigned_branch.public_id=? AND requested_branch.id=ura.branch_id)))
      )
      AND (? = FALSE OR ura.branch_id IS NULL)
    LIMIT 1`,[branchPublicId,req.auth.userId,permissionCode,organizationPublicId,organizationPublicId,branchPublicId,branchPublicId,options.organizationWide===true]);
   if(!rows.length && env.demoSuperUserMode && organizationPublicId) {
    const [demoRows]=await pool.execute(`SELECT 1
     FROM user_role_assignments ura
     JOIN roles r ON r.id=ura.role_id AND r.is_active=TRUE
     JOIN organizations o ON o.id=ura.organization_id AND o.organization_type='BLOOD_BANK' AND o.status='ACTIVE'
     JOIN organization_memberships om ON om.organization_id=o.id AND om.user_id=ura.user_id AND om.membership_status='ACTIVE'
     LEFT JOIN blood_bank_branches assigned_branch ON assigned_branch.id=ura.branch_id AND assigned_branch.organization_id=o.id AND assigned_branch.status='ACTIVE'
     LEFT JOIN blood_bank_branches requested_branch ON requested_branch.public_id=? AND requested_branch.organization_id=o.id AND requested_branch.status='ACTIVE'
     WHERE ura.user_id=? AND ura.revoked_at IS NULL AND r.code='BLOOD_BANK_SUPER_USER'
       AND o.public_id=? AND (? IS NULL OR ura.branch_id IS NULL OR (assigned_branch.public_id=? AND requested_branch.id=ura.branch_id))
       AND (? = FALSE OR ura.branch_id IS NULL)
     LIMIT 1`,[branchPublicId,req.auth.userId,organizationPublicId,branchPublicId,branchPublicId,options.organizationWide===true]);
    if(demoRows.length) {
     req.auth.demoSuperUserMode=true;
    } else {
     throw new HttpError(403,'PERMISSION_DENIED','You do not have permission for this operation in the selected organization or branch.');
    }
   } else if(!rows.length) {
    throw new HttpError(403,'PERMISSION_DENIED','You do not have permission for this operation in the selected organization or branch.');
   }
   req.auth.organizationPublicId=organizationPublicId;req.auth.branchPublicId=branchPublicId;
   next();
  }catch(error){next(error);}
 };
}
module.exports={requirePermission};
