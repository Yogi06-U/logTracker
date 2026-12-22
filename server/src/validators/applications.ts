import { z } from 'zod';

export const objectId = z
  .string()
  .regex(/^[a-f0-9]{24}$/i, 'Invalid MongoDB ObjectId');

const fields = {
  name: z.string().trim().min(1, 'Application name is required').max(80),
  description: z.string().trim().max(500).optional(),
};

export const createApplicationInput = z.strictObject(fields);
export const updateApplicationInput = createApplicationInput
  .partial()
  .refine(
    (value) => value.name !== undefined || value.description !== undefined,
    { message: 'Supply a name or description' },
  );
export const updateStatusInput = z.strictObject({ isActive: z.boolean() });
