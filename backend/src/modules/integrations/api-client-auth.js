'use strict';
const bcrypt=require('bcryptjs');
const {pool}=require('../../database/pool');
const {HttpError}=require('../../utils/http-error');
async function authenticateApiClient(req,res,next){
 try{
  const clientId=req.get('x-client-id');
  const secret=req.get('x-client-secret');
  if(!clientId||!secret)throw new HttpError(401,'API_CLIENT_AUTH_REQUIRED','X-Client-Id and X-Client-Secret headers are required.');
  const [rows]=await pool.execute(
   "SELECT c.id,c.public_id AS publicId,c.created_by_user_id AS createdByUserId,o.public_id AS organizationPublicId,s.secret_hash AS secretHash FROM api_clients c JOIN organizations o ON o.id=c.organization_id JOIN api_client_secrets s ON s.api_client_id=c.id WHERE c.client_id=? AND c.status='ACTIVE' AND o.status='ACTIVE' AND o.organization_type='HOSPITAL' AND s.revoked_at IS NULL AND (s.expires_at IS NULL OR s.expires_at>UTC_TIMESTAMP(3))",
   [clientId]
  );
  let matched=null;
  for(const row of rows){if(await bcrypt.compare(secret,row.secretHash)){matched=row;break;}}
  if(!matched)throw new HttpError(401,'API_CLIENT_INVALID','The API client credentials are invalid, expired or revoked.');
  const [scopes]=await pool.execute("SELECT scope_code AS scopeCode FROM api_client_scopes WHERE api_client_id=?",[matched.id]);
  req.apiClient={id:matched.id,publicId:matched.publicId,createdByUserId:matched.createdByUserId,organizationPublicId:matched.organizationPublicId,scopes:scopes.map(x=>x.scopeCode)};
  next();
 }catch(e){next(e);}
}
function requireApiScope(scope){
 return (req,res,next)=>{
  if(!req.apiClient?.scopes?.includes(scope))return next(new HttpError(403,'API_SCOPE_REQUIRED','The API client is not granted the required scope.'));
  next();
 };
}
module.exports={authenticateApiClient,requireApiScope};
