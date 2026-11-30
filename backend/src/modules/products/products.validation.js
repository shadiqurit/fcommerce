import { z } from 'zod';

const moneySchema = z.union([z.number(), z.string()]).transform((val) => {
  const num = Number(val);
  if (Number.isNaN(num) || num < 0) {
    throw new Error('Must be a non-negative number');
  }
  return num.toFixed(2);
});

export const createProductSchema = z.object({
  productName: z.string().trim().min(1, 'Product name is required').max(191),
  sku: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: moneySchema,
  purchasePrice: moneySchema.optional().nullable(),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateProductSchema = z.object({
  productName: z.string().trim().min(1).max(191).optional(),
  sku: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: moneySchema.optional(),
  purchasePrice: moneySchema.optional().nullable(),
  stockQuantity: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});
