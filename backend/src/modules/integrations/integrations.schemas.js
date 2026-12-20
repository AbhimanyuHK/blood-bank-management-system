'use strict';
const {z}=require('zod');
const createClient=z.object({
 clientName:z.string().trim().min(2).max(120),
 environment:z.enum(['SANDBOX']).default('SANDBOX'),
 scopes:z.array(z.enum(['blood_request.submit','blood_request.read'])).min(1).max(2),
 expiresAt:z.string().datetime().optional()
});
module.exports={createClient};
