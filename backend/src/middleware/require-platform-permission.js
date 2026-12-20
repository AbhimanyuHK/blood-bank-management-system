'use strict';
const {pool}=require('../database/pool');
const {HttpError}=require('../utils/http-error');
function requirePlatformPermission(permissionCode){
 return async(req,res,next)=>{
  try{
   const [rows]=await pool.execute(`SELECT 1 FROM user_role_assignments ura
    JOIN roles r ON r.id=ura.role_id AND r.is_active=TRUE AND r.scope_type='PLATFORM'
    JOIN role_permissions rp ON rp.role_id=r.id
    JOIN permissions p ON p.id=rp.permission_id
    WHERE ura.user_id=? AND ura.organization_id IS NULL AND ura.branch_id IS NULL
      AND ura.revoked_at IS NULL AND p.code=? LIMIT 1`,[req.auth.userId,permissionCode]);
   if(!rows.length)throw new HttpError(403,'PERMISSION_DENIED','A platform-level permission is required.');
   next();
  }catch(error){next(error);}
 };
}
module.exports={requirePlatformPermission};
