import { z } from 'zod';

export const updateSubscriptionSchema = z.object({
  planName: z.string().trim().min(2).max(80),
  status: z.enum(['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED']),
  durationDays: z.coerce.number().int().min(1).max(3650).optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

export const toggleSuperAdminSchema = z.object({
  isSuperAdmin: z.boolean(),
});
