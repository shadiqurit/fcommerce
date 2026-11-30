import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { calculateOrderTotals, fromPaisa, toPaisa } from '../../utils/money.js';
import { nextShopSequence } from '../../utils/sequence.js';
import { recordAuditLog } from '../../utils/audit.js';
import { deductStockForOrder, restoreStockForOrder } from '../inventory/inventory.service.js';

const DEDUCTION_TRIGGER_STATUSES = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
const RESTORATION_TRIGGER_STATUSES = ['CANCELLED', 'RETURNED'];

function shouldDeductOnCreate(stockDeductionRule, orderStatus) {
  if (RESTORATION_TRIGGER_STATUSES.includes(orderStatus)) return false;
  if (stockDeductionRule === 'ON_CREATE') return true;
  return DEDUCTION_TRIGGER_STATUSES.includes(orderStatus);
}

async function resolveOrderItems(tx, shopId, rawItems) {
  const productIds = rawItems
    .filter((i) => i.productId !== null && i.productId !== undefined && i.productId !== '')
    .map((i) => parseBigIntId(i.productId, 'product ID'));

  const productsMap = new Map();
  if (productIds.length > 0) {
    const products = await tx.product.findMany({
      where: {
        shopId,
        id: { in: productIds },
      },
    });
    for (const p of products) {
      productsMap.set(p.id.toString(), p);
    }
  }

  return rawItems.map((item) => {
    if (item.productId !== null && item.productId !== undefined && item.productId !== '') {
      const pid = parseBigIntId(item.productId, 'product ID');
      const product = productsMap.get(pid.toString());
      if (!product) {
        throw new AppError(`Product ID ${pid} not found in this shop`, 404);
      }
      return {
        productId: product.id,
        productName: item.productName?.trim() || product.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice !== undefined ? item.unitPrice : product.price.toString(),
      };
    }

    // Custom item without product master
    if (!item.productName || !item.productName.trim()) {
      throw new AppError('Custom order items must include a product name', 422);
    }
    if (item.unitPrice === undefined) {
      throw new AppError(`Custom item "${item.productName}" must include a unit price`, 422);
    }

    return {
      productId: null,
      productName: item.productName.trim(),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    };
  });
}

export async function listOrders(shopId, query) {
  const { page, limit, skip } = parsePagination(query);
  const where = { shopId };

  if (query.status) {
    where.orderStatus = query.status;
  }
  if (query.paymentStatus) {
    where.paymentStatus = query.paymentStatus;
  }
  if (query.customerId) {
    where.customerId = parseBigIntId(query.customerId, 'customer ID');
  }

  if (query.dateFrom || query.dateTo) {
    where.orderDate = {};
    if (query.dateFrom) where.orderDate.gte = new Date(query.dateFrom);
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      if (query.dateTo.length === 10) end.setHours(23, 59, 59, 999);
      where.orderDate.lte = end;
    }
  }

  const search = (query.search || '').trim();
  if (search) {
    where.OR = [
      { orderNumber: { contains: search } },
      { invoiceNumber: { contains: search } },
      { trackingId: { contains: search } },
      { customer: { name: { contains: search } } },
      { customer: { phone: { contains: search } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        customer: {
          select: { id: true, name: true, phone: true, district: true, area: true },
        },
        items: true,
        _count: { select: { payments: true } },
      },
      orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function getOrder(shopId, idRaw) {
  const id = parseBigIntId(idRaw, 'order ID');
  const order = await prisma.order.findFirst({
    where: { id, shopId },
    include: {
      customer: true,
      items: {
        include: {
          product: {
            select: { id: true, sku: true, stockQuantity: true, isActive: true },
          },
        },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
    },
  });

  if (!order) {
    throw new AppError('Order not found', 404);
  }
  return order;
}

export async function createOrder(shop, userId, input, plan = null) {
  const customerId = parseBigIntId(input.customerId, 'customer ID');

  if (plan?.maxMonthlyOrders !== null && plan?.maxMonthlyOrders !== undefined) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const monthlyCount = await prisma.order.count({
      where: {
        shopId: shop.id,
        orderDate: { gte: monthStart, lte: monthEnd },
      },
    });
    if (monthlyCount >= plan.maxMonthlyOrders) {
      throw new AppError(
        `Monthly order limit reached: your ${plan.name} plan allows up to ${plan.maxMonthlyOrders} orders/month. Please upgrade your plan.`,
        403
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, shopId: shop.id },
    });
    if (!customer) {
      throw new AppError('Customer not found in this shop', 404);
    }

    const resolvedItems = await resolveOrderItems(tx, shop.id, input.items);

    let totals;
    try {
      totals = calculateOrderTotals({
        items: resolvedItems,
        discount: input.discount,
        deliveryCharge: input.deliveryCharge,
        paidAmount: input.advanceAmount,
      });
    } catch (err) {
      throw new AppError(err.message, 400);
    }

    const orderDate = input.orderDate ? new Date(input.orderDate) : new Date();
    const orderNumber = await nextShopSequence(tx, shop.id, 'ORDER', orderDate);
    const invoiceNumber = await nextShopSequence(tx, shop.id, 'INVOICE', orderDate);

    const deductNow = shouldDeductOnCreate(shop.stockDeductionRule, input.orderStatus);

    const order = await tx.order.create({
      data: {
        shopId: shop.id,
        customerId,
        orderNumber,
        invoiceNumber,
        orderDate,
        subtotal: totals.subtotal,
        discount: totals.discount,
        deliveryCharge: totals.deliveryCharge,
        totalAmount: totals.totalAmount,
        advanceAmount: totals.advanceAmount,
        dueAmount: totals.dueAmount,
        orderStatus: input.orderStatus,
        paymentStatus: totals.paymentStatus,
        stockDeducted: deductNow,
        courierName: input.courierName || null,
        trackingId: input.trackingId || null,
        deliveryStatus: input.deliveryStatus || null,
        shippingDate: input.shippingDate ? new Date(input.shippingDate) : null,
        deliveryNotes: input.deliveryNotes || null,
        note: input.note || null,
        items: {
          create: totals.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
          })),
        },
      },
      include: {
        customer: true,
        items: true,
      },
    });

    if (toPaisa(totals.advanceAmount) > 0n) {
      await tx.payment.create({
        data: {
          shopId: shop.id,
          orderId: order.id,
          paymentMethod: input.advancePaymentMethod || 'CASH',
          transactionId: input.advanceTransactionId || null,
          amount: totals.advanceAmount,
          paymentDate: orderDate,
          note: 'Advance payment on order creation',
        },
      });
    }

    if (deductNow) {
      await deductStockForOrder(
        tx,
        shop.id,
        order.id,
        order.items,
        `Stock deducted for order ${order.orderNumber}`
      );
    }

    await recordAuditLog({
      tx,
      shopId: shop.id,
      userId,
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: order.id,
      metadata: { orderNumber, totalAmount: totals.totalAmount },
    });

    const fullOrder = await tx.order.findFirst({
      where: { id: order.id, shopId: shop.id },
      include: {
        customer: true,
        items: true,
        payments: true,
      },
    });

    return fullOrder;
  });
}

export async function updateOrder(shop, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'order ID');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id, shopId: shop.id },
      include: { items: true, payments: true },
    });

    if (!existing) {
      throw new AppError('Order not found', 404);
    }

    if (['CANCELLED', 'RETURNED'].includes(existing.orderStatus) && input.items) {
      throw new AppError('Cannot edit items of a cancelled or returned order', 400);
    }

    let customerId = existing.customerId;
    if (input.customerId !== undefined) {
      customerId = parseBigIntId(input.customerId, 'customer ID');
      const customer = await tx.customer.findFirst({
        where: { id: customerId, shopId: shop.id },
      });
      if (!customer) {
        throw new AppError('Customer not found in this shop', 404);
      }
    }

    const totalPaidPaisa = existing.payments.reduce((sum, p) => sum + toPaisa(p.amount), 0n);

    let itemsForCalc = existing.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice.toString(),
    }));

    const itemsChanged = Array.isArray(input.items);
    if (itemsChanged) {
      itemsForCalc = await resolveOrderItems(tx, shop.id, input.items);
    }

    let totals;
    try {
      totals = calculateOrderTotals({
        items: itemsForCalc,
        discount: input.discount !== undefined ? input.discount : existing.discount.toString(),
        deliveryCharge:
          input.deliveryCharge !== undefined ? input.deliveryCharge : existing.deliveryCharge.toString(),
        paidAmount: fromPaisa(totalPaidPaisa),
      });
    } catch (err) {
      throw new AppError(err.message, 400);
    }

    if (itemsChanged) {
      // If stock was already deducted, restore previous items first then deduct updated items atomically
      if (existing.stockDeducted) {
        await restoreStockForOrder(
          tx,
          shop.id,
          existing.id,
          existing.items,
          `Stock reversed for edit of order ${existing.orderNumber}`
        );
      }

      await tx.orderItem.deleteMany({ where: { orderId: existing.id } });
      await tx.orderItem.createMany({
        data: totals.items.map((item) => ({
          orderId: existing.id,
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
        })),
      });

      if (existing.stockDeducted) {
        await deductStockForOrder(
          tx,
          shop.id,
          existing.id,
          totals.items,
          `Stock deducted after edit of order ${existing.orderNumber}`
        );
      }
    }

    const updated = await tx.order.update({
      where: { id: existing.id },
      data: {
        customerId,
        ...(input.orderDate !== undefined && { orderDate: new Date(input.orderDate) }),
        subtotal: totals.subtotal,
        discount: totals.discount,
        deliveryCharge: totals.deliveryCharge,
        totalAmount: totals.totalAmount,
        advanceAmount: totals.advanceAmount,
        dueAmount: totals.dueAmount,
        paymentStatus: totals.paymentStatus,
        ...(input.courierName !== undefined && { courierName: input.courierName || null }),
        ...(input.trackingId !== undefined && { trackingId: input.trackingId || null }),
        ...(input.deliveryStatus !== undefined && { deliveryStatus: input.deliveryStatus || null }),
        ...(input.shippingDate !== undefined && {
          shippingDate: input.shippingDate ? new Date(input.shippingDate) : null,
        }),
        ...(input.deliveryNotes !== undefined && { deliveryNotes: input.deliveryNotes || null }),
        ...(input.note !== undefined && { note: input.note || null }),
      },
      include: {
        customer: true,
        items: true,
        payments: true,
      },
    });

    await recordAuditLog({
      tx,
      shopId: shop.id,
      userId,
      action: 'ORDER_UPDATED',
      entityType: 'Order',
      entityId: existing.id,
    });

    return updated;
  });
}

export async function updateOrderStatus(shop, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'order ID');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id, shopId: shop.id },
      include: { items: true },
    });

    if (!existing) {
      throw new AppError('Order not found', 404);
    }

    const nextStatus = input.orderStatus;
    let nextStockDeducted = existing.stockDeducted;

    // Deduct stock if entering confirmed/processing/shipped/delivered and not yet deducted
    if (DEDUCTION_TRIGGER_STATUSES.includes(nextStatus) && !existing.stockDeducted) {
      await deductStockForOrder(
        tx,
        shop.id,
        existing.id,
        existing.items,
        `Stock deducted on status change to ${nextStatus} (${existing.orderNumber})`
      );
      nextStockDeducted = true;
    }

    // Restore stock on cancellation or return ONLY IF previously deducted
    if (RESTORATION_TRIGGER_STATUSES.includes(nextStatus) && existing.stockDeducted) {
      await restoreStockForOrder(
        tx,
        shop.id,
        existing.id,
        existing.items,
        `Stock restored on status change to ${nextStatus} (${existing.orderNumber})`
      );
      nextStockDeducted = false;
    }

    const updated = await tx.order.update({
      where: { id: existing.id },
      data: {
        orderStatus: nextStatus,
        stockDeducted: nextStockDeducted,
        ...(input.courierName !== undefined && { courierName: input.courierName || null }),
        ...(input.trackingId !== undefined && { trackingId: input.trackingId || null }),
        ...(input.deliveryStatus !== undefined && { deliveryStatus: input.deliveryStatus || null }),
        ...(input.shippingDate !== undefined && {
          shippingDate: input.shippingDate ? new Date(input.shippingDate) : null,
        }),
        ...(input.deliveryNotes !== undefined && { deliveryNotes: input.deliveryNotes || null }),
      },
      include: {
        customer: true,
        items: true,
        payments: true,
      },
    });

    await recordAuditLog({
      tx,
      shopId: shop.id,
      userId,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'Order',
      entityId: existing.id,
      metadata: { from: existing.orderStatus, to: nextStatus, stockDeducted: nextStockDeducted },
    });

    return updated;
  });
}

export async function getOrderInvoice(shop, idRaw) {
  const id = parseBigIntId(idRaw, 'order ID');
  const order = await prisma.order.findFirst({
    where: { id, shopId: shop.id },
    include: {
      customer: true,
      items: true,
      payments: {
        orderBy: { paymentDate: 'asc' },
      },
    },
  });

  if (!order) {
    throw new AppError('Order not found', 404);
  }

  const paidPaisa = order.payments.reduce((sum, p) => sum + toPaisa(p.amount), 0n);
  const paymentMethods = [...new Set(order.payments.map((p) => p.paymentMethod))];

  return {
    shop: {
      id: shop.id,
      shopName: shop.shopName,
      facebookPageName: shop.facebookPageName,
      phone: shop.phone,
      address: shop.address,
      logoUrl: shop.logoUrl,
      currency: shop.currency,
    },
    order: {
      ...order,
      paidAmount: fromPaisa(paidPaisa),
      paymentMethods,
    },
  };
}
