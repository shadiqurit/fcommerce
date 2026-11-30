import { z } from 'zod';

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(150),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  alternativePhone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  area: z.string().trim().max(100).optional().nullable(),
  allowDuplicate: z.boolean().optional().default(false),
});

export const updateCustomerSchema = createCustomerSchema.partial();
