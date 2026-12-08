import { z } from 'zod';
import { badRequest, malformedJson } from '../domain/errors.js';

export const idSchema = z.string().regex(/^[1-9]\d*$/, 'Must be a positive integer id');
export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
}).strict();
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128),
}).strict();
export const loginSchema = z.object({
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();
export const boardSchema = z.object({ name: z.string().trim().min(1).max(150), description: z.string().trim().max(5000).optional() }).strict();
export const boardPatchSchema = z.object({ name: z.string().trim().min(1).max(150).optional(), description: z.string().trim().max(5000).nullable().optional() }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export const memberSchema = z.object({ email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()), role: z.enum(['manager', 'executor']) }).strict();
export const statusSchema = z.object({ name: z.string().trim().min(1).max(50), position: z.number().int().min(0) }).strict();
export const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(10_000).optional(),
  statusId: idSchema,
  assigneeId: idSchema.optional(),
  dueAt: z.string().datetime({ offset: true }).optional(),
}).strict();
export const taskPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(10_000).nullable().optional(),
  statusId: idSchema.optional(),
  assigneeId: idSchema.nullable().optional(),
  dueAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export const timeEntrySchema = z.object({ minutes: z.number().int().positive().max(1440), comment: z.string().trim().max(2000).optional() }).strict();

export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    if (result.error.issues.some((issue) => issue.code === 'unrecognized_keys')) {
      throw malformedJson('Request contains fields that are not in the API contract');
    }
    throw badRequest('Request validation failed', result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })));
  }
  return result.data;
}
