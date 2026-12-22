'use strict';
const {z}=require('zod');
const donorCreateSchema=z.object({
 dateOfBirth:z.string().date().optional().nullable(),
 sexOrGender:z.string().trim().max(30).optional().nullable(),
 bloodGroup:z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']).optional().nullable(),
 preferredContactMethod:z.enum(['EMAIL','SMS','PHONE','NONE']).default('EMAIL')
});
const donorUpdateSchema=z.object({
 dateOfBirth:z.string().date().nullable().optional(),
 sexOrGender:z.string().trim().max(30).nullable().optional(),
 bloodGroup:z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']).nullable().optional(),
 preferredContactMethod:z.enum(['EMAIL','SMS','PHONE','NONE']).optional()
}).strict().refine(v=>Object.keys(v).length>0);
module.exports={donorCreateSchema,donorUpdateSchema};
