import { z } from 'zod';
import { idSchema } from './file';

const nameSchema = z.string().trim().min(1, 'El nombre no puede estar vacío').max(100, 'Máximo 100 caracteres')
  .refine((v) => !/[\u0000-\u001f]/.test(v), 'El nombre tiene caracteres no permitidos');

export const createFolderSchema = z.object({ name: nameSchema, parent_id: idSchema.nullable() });

export const updateFolderSchema = z
  .object({ name: nameSchema.optional(), parent_id: idSchema.nullable().optional() })
  .refine((v) => v.name !== undefined || v.parent_id !== undefined, 'No hay cambios');

export const deleteFolderSchema = z.object({ move_to: idSchema.nullable().optional() });
