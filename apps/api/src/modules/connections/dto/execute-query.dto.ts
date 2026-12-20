import { z } from 'zod';

export const executeQuerySchema = z.object({
  sql: z.string().min(1, 'SQL cannot be empty').max(100_000, 'Query too large'),
});

export type ExecuteQueryDto = z.infer<typeof executeQuerySchema>;
