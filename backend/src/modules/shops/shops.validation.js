import { z } from 'zod';

export const createShopSchema = z.object({
  shopName: z.string().trim().min(2, 'Shop name is required').max(191),
  facebookPageName: z.string().trim().max(191).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  currency: z.string().trim().min(2).max(10).default('BDT'),
  lowStockThreshold: z.coerce.number().int().min(0).max(10000).default(5),
  stockDeductionRule: z.enum(['ON_CONFIRM', 'ON_CREATE']).default('ON_CONFIRM'),
});

export const updateShopSchema = createShopSchema.partial();
