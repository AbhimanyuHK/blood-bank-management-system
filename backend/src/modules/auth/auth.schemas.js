'use strict';

const { z } = require('zod');

const passwordSchema = z.string().min(12).max(128).regex(/[a-z]/, 'Password must contain a lowercase letter.').regex(/[A-Z]/, 'Password must contain an uppercase letter.').regex(/[0-9]/, 'Password must contain a number.');
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.email().max(254).optional(),
  phoneE164: z.string().regex(/^\+[1-9]\d{7,14}$/).optional(),
  password: passwordSchema
}).refine((value) => value.email || value.phoneE164, { message: 'Provide an email address or phone number.' });

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128)
});

module.exports = { registerSchema, loginSchema };
