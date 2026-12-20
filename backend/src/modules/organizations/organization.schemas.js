'use strict';
const { z } = require('zod');
const publicId = z.string().uuid();
const orgType = z.enum(['BLOOD_BANK', 'HOSPITAL']);
const organizationCreateSchema = z.object({
  organizationType: orgType,
  legalName: z.string().trim().min(2).max(200),
  displayName: z.string().trim().min(2).max(160),
  registrationNumber: z.string().trim().max(100).optional().nullable(),
  email: z.string().email().max(254).optional().nullable(),
  phoneE164: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional().nullable(),
  addressLine1: z.string().max(200).optional().nullable(),
  addressLine2: z.string().max(200).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  stateOrRegion: z.string().max(100).optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  countryCode: z.string().regex(/^[A-Z]{2}$/).optional().nullable(),
  timezone: z.string().max(64).default('UTC'),
  licenseNumber: z.string().max(100).optional().nullable(),
  licenseValidUntil: z.string().date().optional().nullable(),
  facilityCode: z.string().max(60).optional().nullable(),
  facilityType: z.enum(['GENERAL','MULTISPECIALTY','SPECIALTY','TEACHING','TRAUMA','OTHER']).optional()
});
const organizationUpdateSchema = z.object({
  legalName: z.string().trim().min(2).max(200).optional(),
  displayName: z.string().trim().min(2).max(160).optional(),
  email: z.string().email().max(254).nullable().optional(),
  phoneE164: z.string().regex(/^\+[1-9][0-9]{7,14}$/).nullable().optional(),
  addressLine1: z.string().max(200).nullable().optional(),
  addressLine2: z.string().max(200).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  stateOrRegion: z.string().max(100).nullable().optional(),
  postalCode: z.string().max(20).nullable().optional(),
  countryCode: z.string().regex(/^[A-Z]{2}$/).nullable().optional(),
  timezone: z.string().max(64).optional()
}).strict().refine(v => Object.keys(v).length > 0);
const branchCreateSchema = z.object({
  branchCode: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(160),
  addressLine1: z.string().max(200).optional().nullable(),
  addressLine2: z.string().max(200).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  stateOrRegion: z.string().max(100).optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  countryCode: z.string().regex(/^[A-Z]{2}$/).optional().nullable(),
  timezone: z.string().max(64).default('UTC'),
  contactEmail: z.string().email().max(254).optional().nullable(),
  contactPhoneE164: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional().nullable()
});
const organizationStatusSchema = z.object({ status: z.enum(['ACTIVE','SUSPENDED','CLOSED']) });
const branchStatusSchema = z.object({ status: z.enum(['ACTIVE','SUSPENDED','CLOSED']) });
const membershipCreateSchema = z.object({ userPublicId: publicId });
const membershipStatusSchema = z.object({ status: z.enum(['ACTIVE','SUSPENDED','ENDED']) });
const roleAssignmentSchema = z.object({ userPublicId: publicId, roleCode: z.string().min(2).max(60), branchPublicId: publicId.optional().nullable() });
const departmentCreateSchema = z.object({ departmentCode: z.string().trim().min(1).max(40), name: z.string().trim().min(2).max(120) });
const publicIdParamsSchema = z.object({ publicId });
module.exports = { organizationCreateSchema, organizationUpdateSchema, branchCreateSchema, membershipCreateSchema, membershipStatusSchema, organizationStatusSchema, branchStatusSchema, roleAssignmentSchema, departmentCreateSchema, publicIdParamsSchema };
