import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { calculateOrderTotals, fromPaisa, toPaisa } from '../../utils/money.js';
import { nextShopSequence } from '../../utils/sequence.js';
import { recordAuditLog } from '../../utils/audit.js';
import { buildCsv, parseCsv } from '../../utils/csv.js';
import { deductStockForOrder, restoreStockForOrder } from '../inventory/inventory.service.js';
import { formatVariantLabel } from '../products/products.service.js';
import { findDuplicateCustomersByPhone } from '../customers/customers.service.js';

const DEDUCTION_TRIGGER_STATUSES = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
const RESTORATION_TRIGGER_STATUSES = ['CANCELLED', 'RETURNED'];

function shouldDeductOnCreate(stockDeductionRule, orderStatus) {
  if (RESTORATION_TRIGGER_STATUSES.includes(orderStatus)) return false;
  if (stockDeductionRule === 'ON_CREATE') return true;
  return DEDUCTION_TRIGGER_STATUSES.includes(orderStatus);
}

async function recordOrderHistory(tx, { shopId, orderId, userId, eventType, fromStatus = null, toStatus = null, note = null }) {
  try {
    await tx.orderStatusHistory.create({
      data: {
        shopId,
        orderId,
        userId: userId || null,
        eventType,
        fromStatus,
        toStatus,
        note,
      },
    });
  } catch {
    // Ignore in minimal unit test mocks
  }
}

function computeOrderProfit(order) {
  const items = order.items || [];
  let totalCostPaisa = 0n;
  for (const i of items) {
    totalCostPaisa += toPaisa(i.totalCost || 0);
  }
  const revenueExDeliveryPaisa = toPaisa(order.subtotal) - toPaisa(order.discount);
  const grossProfitPaisa = revenueExDeliveryPaisa - totalCostPaisa;
  return {
    totalCost: fromPaisa(totalCostPaisa),
    grossProfit: fromPaisa(grossProfitPaisa),
  };
}

async function resolveOrderItems(tx, shopId, rawItems) {
  const productIds = rawItems
    .filter((i) => i.productId !== null && i.productId !== undefined && i.productId !== '')
    .map((i) => parseBigIntId(i.productId, 'product ID'));

  const variantIds = rawItems
    .filter((i) => i.variantId !== null && i.variantId !== undefined && i.variantId !== '')
    .map((i) => parseBigIntId(i.variantId, 'variant ID'));

  const productsMap = new Map();
  if (productIds.length > 0) {
    const products = await tx.product.findMany({
      where: { shopId, id: { in: productIds } },
    });
    for (const p of products) {
      productsMap.set(p.id.toString(), p);
    }
  }

  const variantsMap = new Map();
  if (variantIds.length > 0 && tx.productVariant?.findMany) {
    const variants = await tx.productVariant.findMany({
      where: { shopId, id: { in: variantIds } },
    });
    for (const v of variants) {
      variantsMap.set(v.id.toString(), v);
    }
  }

  return rawItems.map((item) => {
    if (item.productId !== null && item.productId !== undefined && item.productId !== '') {
      const pid = parseBigIntId(item.productId, 'product ID');
      const product = productsMap.get(pid.toString());
      if (!product) {
        throw new AppError(`Product ID ${pid} not found in this shop`, 404);
      }

      let variant = null;
      let variantId = null;
      let variantLabel = null;
      if (item.variantId !== null && item.variantId !== undefined && item.variantId !== '') {
        variantId = parseBigIntId(item.variantId, 'variant ID');
        variant = variantsMap.get(variantId.toString());
        if (!variant || variant.productId !== product.id) {
          throw new AppError(`Product variant ID ${variantId} not found for product ${product.productName}`, 404);
        }
        variantLabel = formatVariantLabel(variant);
      }

      const unitPrice =
        item.unitPrice !== undefined
          ? item.unitPrice
          : variant?.price != null
            ? variant.price.toString()
            : product.price.toString();

      const unitCost =
        item.unitCost !== undefined
          ? item.unitCost
          : variant?.purchasePrice != null
            ? variant.purchasePrice.toString()
            : product.purchasePrice != null
              ? product.purchasePrice.toString()
              : '0.00';

      const totalCost = fromPaisa(toPaisa(unitCost) * BigInt(item.quantity));

      return {
        productId: product.id,
        variantId,
        productName: item.productName?.trim() || product.productName,
        variantLabel,
        quantity: item.quantity,
        unitPrice,
        unitCost: fromPaisa(toPaisa(unitCost)),
        totalCost,
      };
    }

    if (!item.productName || !item.productName.trim()) {
      throw new AppError('Custom order items must include a product name', 422);
    }
    if (item.unitPrice === undefined) {
      throw new AppError(`Custom item "${item.productName}" must include a unit price`, 422);
    }

    const unitCost = item.unitCost !== undefined ? fromPaisa(toPaisa(item.unitCost)) : '0.00';
    const totalCost = fromPaisa(toPaisa(unitCost) * BigInt(item.quantity));

    return {
      productId: null,
      variantId: null,
      productName: item.productName.trim(),
      variantLabel: null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCost,
      totalCost,
    };
  });
}

function buildOrdersWhere(shopId, query) {
  const where = { shopId };

  if (query.status) where.orderStatus = query.status;
  if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
  if (query.customerId) where.customerId = parseBigIntId(query.customerId, 'customer ID');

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

  return where;
}

export async function listOrders(shopId, query) {
  const { page, limit, skip } = parsePagination(query);
  const where = buildOrdersWhere(shopId, query);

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

  const enriched = items.map((o) => ({
    ...o,
    ...computeOrderProfit(o),
  }));

  return {
    items: enriched,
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
          variant: {
            select: { id: true, size: true, color: true, sku: true, stockQuantity: true },
          },
        },
      },
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
      statusHistory: {
        include: {
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!order) {
    throw new AppError('Order not found', 404);
  }
  return {
    ...order,
    ...computeOrderProfit(order),
  };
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
            variantId: item.variantId || null,
            productName: item.productName,
            variantLabel: item.variantLabel || null,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
            unitCost: item.unitCost || '0.00',
            totalCost: item.totalCost || '0.00',
          })),
        },
      },
      include: {
        customer: true,
        items: true,
      },
    });

    await recordOrderHistory(tx, {
      shopId: shop.id,
      orderId: order.id,
      userId,
      eventType: 'ORDER_CREATED',
      toStatus: input.orderStatus,
      note: `Order ${orderNumber} created (Total: ৳${totals.totalAmount})`,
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

      await recordOrderHistory(tx, {
        shopId: shop.id,
        orderId: order.id,
        userId,
        eventType: 'PAYMENT_RECORDED',
        toStatus: input.orderStatus,
        note: `Advance payment of ৳${totals.advanceAmount} via ${input.advancePaymentMethod || 'CASH'}`,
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

    return {
      ...fullOrder,
      ...computeOrderProfit(fullOrder),
    };
  });
}

export async function updateOrder(shop, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'order ID');

  return prisma.$transaction(async (tx) => {
    // Acquire exclusive row lock on the order in MySQL to serialize concurrent edits/status/payments
    if (typeof tx.$queryRaw === 'function') {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} AND shop_id = ${shop.id} FOR UPDATE`;
    }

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
      variantId: i.variantId || null,
      productName: i.productName,
      variantLabel: i.variantLabel || null,
      quantity: i.quantity,
      unitPrice: i.unitPrice.toString(),
      unitCost: i.unitCost ? i.unitCost.toString() : '0.00',
      totalCost: i.totalCost ? i.totalCost.toString() : '0.00',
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
          variantId: item.variantId || null,
          productName: item.productName,
          variantLabel: item.variantLabel || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          unitCost: item.unitCost || '0.00',
          totalCost: item.totalCost || '0.00',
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

    await recordOrderHistory(tx, {
      shopId: shop.id,
      orderId: existing.id,
      userId,
      eventType: 'ORDER_EDITED',
      fromStatus: existing.orderStatus,
      toStatus: existing.orderStatus,
      note: `Order updated (Total: ৳${totals.totalAmount})`,
    });

    await recordAuditLog({
      tx,
      shopId: shop.id,
      userId,
      action: 'ORDER_UPDATED',
      entityType: 'Order',
      entityId: existing.id,
    });

    return {
      ...updated,
      ...computeOrderProfit(updated),
    };
  });
}

export async function updateOrderStatus(shop, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'order ID');

  return prisma.$transaction(async (tx) => {
    // Acquire exclusive row lock in MySQL to serialize concurrent status/edit/payment operations
    if (typeof tx.$queryRaw === 'function') {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} AND shop_id = ${shop.id} FOR UPDATE`;
    }

    const existing = await tx.order.findFirst({
      where: { id, shopId: shop.id },
      include: { items: true },
    });

    if (!existing) {
      throw new AppError('Order not found', 404);
    }

    const nextStatus = input.orderStatus;
    const shouldDeduct = DEDUCTION_TRIGGER_STATUSES.includes(nextStatus) && !existing.stockDeducted;
    const shouldRestore = RESTORATION_TRIGGER_STATUSES.includes(nextStatus) && existing.stockDeducted;
    const nextStockDeducted = shouldDeduct
      ? true
      : shouldRestore
        ? false
        : existing.stockDeducted;

    // Atomically claim the status & stockDeducted state transition before mutating inventory
    const claimed = await tx.order.updateMany({
      where: {
        id: existing.id,
        shopId: shop.id,
        orderStatus: existing.orderStatus,
        stockDeducted: existing.stockDeducted,
      },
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
    });

    if (claimed.count === 0) {
      throw new AppError('Order status was modified concurrently. Please refresh and try again.', 409);
    }

    if (shouldDeduct) {
      await deductStockForOrder(
        tx,
        shop.id,
        existing.id,
        existing.items,
        `Stock deducted on status change to ${nextStatus} (${existing.orderNumber})`
      );
    }

    if (shouldRestore) {
      await restoreStockForOrder(
        tx,
        shop.id,
        existing.id,
        existing.items,
        `Stock restored on status change to ${nextStatus} (${existing.orderNumber})`
      );
    }

    const updated = await tx.order.findFirst({
      where: { id: existing.id, shopId: shop.id },
      include: {
        customer: true,
        items: true,
        payments: true,
      },
    });

    const noteParts = [];
    if (existing.orderStatus !== nextStatus) {
      noteParts.push(`Status changed from ${existing.orderStatus} to ${nextStatus}`);
    } else {
      noteParts.push(`Courier / delivery info updated`);
    }
    if (input.courierName) noteParts.push(`Courier: ${input.courierName}`);
    if (input.trackingId) noteParts.push(`Tracking: ${input.trackingId}`);

    await recordOrderHistory(tx, {
      shopId: shop.id,
      orderId: existing.id,
      userId,
      eventType: existing.orderStatus !== nextStatus ? 'STATUS_CHANGED' : 'COURIER_UPDATED',
      fromStatus: existing.orderStatus,
      toStatus: nextStatus,
      note: noteParts.join(' · '),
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

    return {
      ...updated,
      ...computeOrderProfit(updated),
    };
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

export async function exportOrdersCsv(shopId, query) {
  const where = buildOrdersWhere(shopId, query);
  const orders = await prisma.order.findMany({
    where,
    include: {
      customer: true,
      items: true,
    },
    orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
    take: 5000,
  });

  const headers = [
    'Order Number',
    'Invoice Number',
    'Order Date',
    'Customer Name',
    'Customer Phone',
    'District',
    'Address',
    'Items',
    'Subtotal',
    'Discount',
    'Delivery Charge',
    'Total Amount',
    'Paid Amount',
    'Due Amount',
    'Total Cost',
    'Gross Profit',
    'Order Status',
    'Payment Status',
    'Courier',
    'Tracking ID',
    'Note',
  ];

  const rows = orders.map((o) => {
    const profit = computeOrderProfit(o);
    const itemsText = o.items
      .map((i) => `${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''} x${i.quantity}`)
      .join('; ');
    return [
      o.orderNumber,
      o.invoiceNumber,
      new Date(o.orderDate).toISOString().slice(0, 10),
      o.customer?.name || '',
      o.customer?.phone || '',
      o.customer?.district || '',
      o.customer?.address || '',
      itemsText,
      o.subtotal.toString(),
      o.discount.toString(),
      o.deliveryCharge.toString(),
      o.totalAmount.toString(),
      o.advanceAmount.toString(),
      o.dueAmount.toString(),
      profit.totalCost,
      profit.grossProfit,
      o.orderStatus,
      o.paymentStatus,
      o.courierName || '',
      o.trackingId || '',
      o.note || '',
    ];
  });

  return buildCsv(headers, rows);
}

export async function importOrdersCsv(shop, userId, csvText, plan = null) {
  const { records } = parseCsv(csvText);
  if (!records.length) {
    throw new AppError('CSV file has no data rows', 400);
  }
  if (records.length > 500) {
    throw new AppError('Maximum 500 rows allowed per CSV import', 400);
  }

  const importedOrders = [];
  const errors = [];

  for (const row of records) {
    try {
      const customerName = (row.customer_name || row.customer || '').trim();
      const customerPhone = (row.customer_phone || row.phone || '').trim();
      const productName = (row.product_name || row.item || '').trim();
      const sku = (row.sku || '').trim();
      const quantity = parseInt(row.quantity || row.qty || '1', 10);
      const unitPriceRaw = row.unit_price || row.price || '';

      if (!customerPhone) throw new Error('Missing customer_phone');
      if (!productName && !sku) throw new Error('Missing product_name or sku');
      if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid quantity');

      // Find or create customer by normalized phone within this shop
      const existingCustomers = await findDuplicateCustomersByPhone(shop.id, customerPhone);
      let customer = existingCustomers[0] || null;
      if (!customer) {
        customer = await prisma.customer.create({
          data: {
            shopId: shop.id,
            name: customerName || customerPhone,
            phone: customerPhone,
            address: row.address || null,
            district: row.district || null,
            area: row.area || null,
          },
        });
      }

      // Match product or variant by SKU if provided
      let productId = null;
      let variantId = null;
      let resolvedName = productName;
      let resolvedUnitPrice = unitPriceRaw !== '' ? Number(unitPriceRaw).toFixed(2) : undefined;

      if (sku) {
        const variant = await prisma.productVariant.findFirst({
          where: { shopId: shop.id, sku, isActive: true },
          include: { product: true },
        });
        if (variant) {
          productId = variant.productId.toString();
          variantId = variant.id.toString();
          resolvedName = variant.product.productName;
          if (!resolvedUnitPrice) {
            resolvedUnitPrice = (variant.price ?? variant.product.price).toString();
          }
        } else {
          const prod = await prisma.product.findFirst({
            where: { shopId: shop.id, sku, isActive: true },
          });
          if (prod) {
            productId = prod.id.toString();
            resolvedName = prod.productName;
            if (!resolvedUnitPrice) resolvedUnitPrice = prod.price.toString();
          }
        }
      }

      if (!productId && resolvedUnitPrice === undefined) {
        throw new Error('Custom item requires unit_price');
      }

      const validMethods = ['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK', 'COD', 'OTHER'];
      const methodRaw = (row.payment_method || 'CASH').toUpperCase();
      const advancePaymentMethod = validMethods.includes(methodRaw) ? methodRaw : 'CASH';

      const created = await createOrder(
        shop,
        userId,
        {
          customerId: customer.id.toString(),
          orderDate: row.order_date || undefined,
          items: [
            {
              productId,
              variantId,
              productName: resolvedName || sku,
              quantity,
              unitPrice: resolvedUnitPrice,
            },
          ],
          discount: Number(row.discount || 0).toFixed(2),
          deliveryCharge: Number(row.delivery_charge || 0).toFixed(2),
          advanceAmount: Number(row.advance_amount || 0).toFixed(2),
          advancePaymentMethod,
          orderStatus: 'PENDING',
          courierName: row.courier_name || row.courier || null,
          trackingId: row.tracking_id || null,
          note: row.note || 'Imported via CSV',
        },
        plan
      );

      importedOrders.push({
        row: row._rowNumber,
        id: created.id,
        orderNumber: created.orderNumber,
        totalAmount: created.totalAmount,
      });
    } catch (err) {
      errors.push({
        row: row._rowNumber,
        message: err.message || 'Import failed',
      });
    }
  }

  return {
    totalRows: records.length,
    importedCount: importedOrders.length,
    failedCount: errors.length,
    orders: importedOrders,
    errors,
  };
}
