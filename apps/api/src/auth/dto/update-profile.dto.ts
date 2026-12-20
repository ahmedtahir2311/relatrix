import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.email('Invalid email address').optional(),
  avatarUrl: z.url('Invalid URL').optional().nullable(),
}).refine(
  (data) => Object.values(data).some((v) => v !== undefined),
  { error: 'At least one field must be provided' },
);

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
