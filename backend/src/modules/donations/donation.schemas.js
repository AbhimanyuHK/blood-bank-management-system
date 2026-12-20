'use strict';
const {z}=require('zod');
const uuid=z.string().uuid();
const collectionSchema=z.object({
 donorPublicId:uuid,appointmentPublicId:uuid,donationCode:z.string().trim().min(3).max(60),
 donationType:z.enum(['WHOLE_BLOOD','APHERESIS','OTHER_APPROVED']).default('WHOLE_BLOOD'),
 collectedAt:z.string().datetime({offset:true}).optional(),unitCode:z.string().trim().min(3).max(80),
 collectedVolumeMl:z.number().positive().max(2000).optional().nullable(),
 anticoagulantCode:z.string().trim().max(40).optional().nullable(),notes:z.string().trim().max(2000).optional().nullable()
}).strict();
module.exports={collectionSchema};
