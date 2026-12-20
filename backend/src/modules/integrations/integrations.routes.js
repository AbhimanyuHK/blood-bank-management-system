'use strict';
const crypto=require('node:crypto');
const express=require('express');
const {authenticate}=require('../../middleware/authenticate');
const {requirePermission}=require('../../middleware/require-permission');
const {validate}=require('../../middleware/validate');
const {asyncHandler}=require('../../utils/async-handler');
const {HttpError}=require('../../utils/http-error');
const {pool}=require('../../database/pool');
const {requestCreate}=require('../operations/operations.schemas');
const operations=require('../operations/operations.service');
const schemas=require('./integrations.schemas');
const service=require('./integrations.service');
const {authenticateApiClient,requireApiScope}=require('./api-client-auth');
const router=express.Router();
const management=express.Router();
management.use(authenticate);
management.post('/',requirePermission('integration.client.manage'),validate(schemas.createClient),asyncHandler(async(req,res)=>{
 const data=await service.createClient(req.auth.organizationPublicId,req.auth.userId,req.body);
 res.status(201).json({data,meta:{requestId:req.id}});
}));
management.get('/',requirePermission('integration.client.manage'),asyncHandler(async(req,res)=>res.json({data:await service.listClients(req.auth.organizationPublicId),meta:{requestId:req.id}})));
management.post('/:publicId/rotate',requirePermission('integration.secret.rotate'),asyncHandler(async(req,res)=>res.json({data:await service.rotateSecret(req.auth.organizationPublicId,req.params.publicId),meta:{requestId:req.id}})));
management.post('/:publicId/revoke',requirePermission('integration.secret.rotate'),asyncHandler(async(req,res)=>res.json({data:await service.revokeClient(req.auth.organizationPublicId,req.params.publicId),meta:{requestId:req.id}})));

router.use('/clients',management);

const erp=express.Router();
erp.use(authenticateApiClient);
erp.post('/blood-requests',requireApiScope('blood_request.submit'),validate(requestCreate),asyncHandler(async(req,res)=>{
 if(req.body.channel!=='HOSPITAL')throw new HttpError(422,'HOSPITAL_REQUEST_REQUIRED','ERP/HIS clients may submit hospital requests only.');
 const key=req.get('idempotency-key');
 if(!key||key.length<8||key.length>128)throw new HttpError(400,'IDEMPOTENCY_KEY_REQUIRED','Provide an Idempotency-Key between 8 and 128 characters.');
 const hash=crypto.createHash('sha256').update(JSON.stringify(req.body)).digest('hex');
 try{
  await pool.execute("INSERT INTO idempotency_records (api_client_id,idempotency_key,request_hash,expires_at) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 24 HOUR))",[req.apiClient.id,key,hash]);
 }catch(error){
  if(error.code!=='ER_DUP_ENTRY')throw error;
  const [existing]=await pool.execute("SELECT request_hash AS requestHash,response_status AS responseStatus,response_body AS responseBody FROM idempotency_records WHERE api_client_id=? AND idempotency_key=? AND expires_at>UTC_TIMESTAMP(3)",[req.apiClient.id,key]);
  if(!existing[0])throw new HttpError(409,'IDEMPOTENCY_KEY_EXPIRED','This idempotency key has expired; use a new key.');
  if(existing[0].requestHash!==hash)throw new HttpError(409,'IDEMPOTENCY_KEY_REUSED','The same idempotency key was used with a different request body.');
  if(existing[0].responseBody)return res.status(existing[0].responseStatus||201).json(existing[0].responseBody);
  throw new HttpError(409,'IDEMPOTENT_REQUEST_IN_PROGRESS','A request with this key is already being processed; retry after a short delay.');
 }
 try{
  const data=await operations.createRequest(req.apiClient.createdByUserId,{...req.body,channel:'HOSPITAL'},req.apiClient.organizationPublicId,req.apiClient.id);
  const response={data,meta:{requestId:req.id}};
  await pool.execute("UPDATE idempotency_records SET response_status=201,response_body=?,resource_type='BLOOD_REQUEST',resource_public_id=? WHERE api_client_id=? AND idempotency_key=?",[JSON.stringify(response),data.publicId,req.apiClient.id,key]);
  res.status(201).json(response);
 }catch(error){
  await pool.execute("DELETE FROM idempotency_records WHERE api_client_id=? AND idempotency_key=? AND response_body IS NULL",[req.apiClient.id,key]).catch(()=>{});
  throw error;
 }
}));
erp.get('/blood-requests',requireApiScope('blood_request.read'),asyncHandler(async(req,res)=>{
 const data=await operations.listHospitalRequests(req.apiClient.organizationPublicId);
 res.json({data,meta:{requestId:req.id}});
}));
router.use('/v1',erp);
module.exports={integrationRoutes:router};
