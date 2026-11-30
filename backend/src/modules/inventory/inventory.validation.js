import { z } from 'zod';

export const stockAdjustmentSchema = z.object({
  productId: z.union([z.string(), z.number()]),
  movementType: z.enum(['PURCHASE', 'RESTOCK', 'ADJUSTMENT', 'SALE_RETURN']),
  quantity: z.coerce.number().int().refine((v) => v !== 0, 'Quantity cannot be zero'),
  note: z.string().trim().max(500).optional().nullable(),
});
