'use strict';
const { z } = require('zod');
const uuid = z.string().uuid();
const dateTime = z.string().datetime({ offset: true });
const slotCreateSchema = z.object({
  startsAt: dateTime, endsAt: dateTime, capacity: z.number().int().min(1).max(100)
}).strict()
  .refine(v => new Date(v.endsAt) > new Date(v.startsAt), { path: ['endsAt'], message: 'End must follow start.' })
  .refine(v => new Date(v.startsAt) > new Date(), { path: ['startsAt'], message: 'Slot must be in the future.' });
const appointmentCreateSchema = z.object({ slotPublicId: uuid, notes: z.string().trim().max(500).optional().nullable() }).strict();
const cancelSchema = z.object({ reason: z.string().trim().min(3).max(500).optional() }).strict();
const statusSchema = z.object({
  status: z.enum(['CONFIRMED','CHECKED_IN','REJECTED','CANCELLED','NO_SHOW']),
  reason: z.string().trim().min(3).max(500).optional()
}).strict().refine(v => !['REJECTED','CANCELLED','NO_SHOW'].includes(v.status) || Boolean(v.reason), {
  path: ['reason'], message: 'A reason is required for this transition.'
});
const slotStatusSchema = z.object({ status: z.enum(['CLOSED','CANCELLED']) }).strict();
const assessmentSchema = z.object({
  outcome: z.enum(['ELIGIBLE','TEMPORARILY_DEFERRED','PERMANENTLY_DEFERRED','INCOMPLETE']),
  protocolVersion: z.string().trim().min(1).max(40),
  reasonCode: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable()
}).strict();
module.exports = { slotCreateSchema, appointmentCreateSchema, cancelSchema, statusSchema, slotStatusSchema, assessmentSchema };
