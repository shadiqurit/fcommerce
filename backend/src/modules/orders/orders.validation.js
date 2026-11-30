import { z } from 'zod';

const nonNegativeMoney = z.union([z.number(), z.string()]).transform((val) => {
  const num = Number(val);
  if (Number.isNaN(num) || num < 0) {
    throw new Error('Amount must be a non-negative number');
  }
  return num.toFixed(2);
});

const orderItemSchema = z.object({
  productId: z.union([z.string(), z.number()]).optional().nullable(),
  variantId: z.union([z.string(), z.number()]).optional().nullable(),
  productName: z.string().trim().min(1, 'Product name is required').max(191).optional(),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
  unitPrice: nonNegativeMoney.optional(),
  unitCost: nonNegativeMoney.optional(),
});

export const importOrdersCsvSchema = z.object({
  csvText: z.string().min(10, 'CSV content is required'),
});

export const createOrderSchema = z.object({
  customerId: z.union([z.string(), z.number()]),
  orderDate: z.string().optional(),
  items: z.array(orderItemSchema).min(1, 'At least one order item is required'),
  discount: nonNegativeMoney.default('0.00'),
  deliveryCharge: nonNegativeMoney.default('0.00'),
  advanceAmount: nonNegativeMoney.default('0.00'),
  advancePaymentMethod: z
    .enum(['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER'])
    .default('CASH'),
  advanceTransactionId: z.string().trim().max(120).optional().nullable(),
  orderStatus: z
    .enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'])
    .default('PENDING'),
  courierName: z.string().trim().max(100).optional().nullable(),
  trackingId: z.string().trim().max(120).optional().nullable(),
  deliveryStatus: z.string().trim().max(60).optional().nullable(),
  shippingDate: z.string().optional().nullable(),
  deliveryNotes: z.string().trim().max(1000).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
});

export const updateOrderSchema = z.object({
  customerId: z.union([z.string(), z.number()]).optional(),
  orderDate: z.string().optional(),
  items: z.array(orderItemSchema).min(1).optional(),
  discount: nonNegativeMoney.optional(),
  deliveryCharge: nonNegativeMoney.optional(),
  courierName: z.string().trim().max(100).optional().nullable(),
  trackingId: z.string().trim().max(120).optional().nullable(),
  deliveryStatus: z.string().trim().max(60).optional().nullable(),
  shippingDate: z.string().optional().nullable(),
  deliveryNotes: z.string().trim().max(1000).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
});

export const updateOrderStatusSchema = z.object({
  orderStatus: z.enum([
    'PENDING',
    'CONFIRMED',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'RETURNED',
  ]),
  courierName: z.string().trim().max(100).optional().nullable(),
  trackingId: z.string().trim().max(120).optional().nullable(),
  deliveryStatus: z.string().trim().max(60).optional().nullable(),
  shippingDate: z.string().optional().nullable(),
  deliveryNotes: z.string().trim().max(1000).optional().nullable(),
});
