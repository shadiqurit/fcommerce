import { z } from 'zod';

const positiveMoneySchema = z.union([z.number(), z.string()]).transform((val) => {
  const num = Number(val);
  if (Number.isNaN(num) || num <= 0) {
    throw new Error('Payment amount must be greater than zero');
  }
  return num.toFixed(2);
});

export const createPaymentSchema = z.object({
  paymentMethod: z.enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER']),
  transactionId: z.string().trim().max(120).optional().nullable(),
  amount: positiveMoneySchema,
  paymentDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  note: z.string().trim().max(500).optional().nullable(),
});
