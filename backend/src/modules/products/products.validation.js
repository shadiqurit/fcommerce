import { z } from 'zod';

const moneySchema = z.union([z.number(), z.string()]).transform((val) => {
  const num = Number(val);
  if (Number.isNaN(num) || num < 0) {
    throw new Error('Must be a non-negative number');
  }
  return num.toFixed(2);
});

const optionalMoneySchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    if (Number.isNaN(num) || num < 0) {
      throw new Error('Must be a non-negative number');
    }
    return num.toFixed(2);
  });

const variantSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  size: z.string().trim().max(50).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  sku: z.string().trim().max(80).optional().nullable(),
  price: optionalMoneySchema,
  purchasePrice: optionalMoneySchema,
  stockQuantity: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const createProductSchema = z.object({
  productName: z.string().trim().min(1, 'Product name is required').max(191),
  sku: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: moneySchema,
  purchasePrice: optionalMoneySchema,
  stockQuantity: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  variants: z.array(variantSchema).optional(),
});

export const updateProductSchema = z.object({
  productName: z.string().trim().min(1).max(191).optional(),
  sku: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  price: moneySchema.optional(),
  purchasePrice: optionalMoneySchema.optional(),
  stockQuantity: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  variants: z.array(variantSchema).optional(),
});
