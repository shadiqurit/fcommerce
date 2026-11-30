import { z } from 'zod';

const positiveMoney = z.union([z.number(), z.string()]).transform((val) => {
  const num = Number(val);
  if (Number.isNaN(num) || num <= 0) {
    throw new Error('Expense amount must be greater than zero');
  }
  return num.toFixed(2);
});

export const createExpenseSchema = z.object({
  expenseTitle: z.string().trim().min(1, 'Expense title is required').max(191),
  category: z.string().trim().min(1, 'Category is required').max(100),
  amount: positiveMoney,
  expenseDate: z.string().optional(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const updateExpenseSchema = createExpenseSchema.partial();
