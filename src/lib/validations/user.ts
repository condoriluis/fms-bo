import { z } from 'zod';
import { emailSchema, nameSchema } from './auth';

export const ROLES = ['ADMIN', 'USER'] as const;

export const createUserSchema = z.object({ name: nameSchema, email: emailSchema, role: z.enum(ROLES) });

export const updateUserSchema = z
  .object({ role: z.enum(ROLES).optional(), active: z.boolean().optional() })
  .refine((v) => v.role !== undefined || v.active !== undefined, 'No hay cambios');
