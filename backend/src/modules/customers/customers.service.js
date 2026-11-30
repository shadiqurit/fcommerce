import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';
import { recordAuditLog } from '../../utils/audit.js';

/**
 * Normalizes Bangladesh phone numbers for duplicate detection.
 * E.g. "+880 1711-223344", "8801711223344", "01711223344" -> "01711223344"
 */
export function normalizeBdPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('88') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits;
}

export async function findDuplicateCustomersByPhone(shopId, phone, excludeId = null) {
  const targetNorm = normalizeBdPhone(phone);
  if (!targetNorm || targetNorm.length < 5) return [];

  const lastFour = targetNorm.slice(-4);
  const candidates = await prisma.customer.findMany({
    where: {
      shopId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [
        { phone: { contains: lastFour } },
        { alternativePhone: { contains: lastFour } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return candidates.filter((c) => {
    const p1 = normalizeBdPhone(c.phone);
    const p2 = normalizeBdPhone(c.alternativePhone);
    return p1 === targetNorm || (p2 && p2 === targetNorm);
  });
}

export async function listCustomers(shopId, query) {
  const { page, limit, skip } = parsePagination(query);
  const search = (query.search || '').trim();

  const where = { shopId };
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { phone: { contains: search } },
      { alternativePhone: { contains: search } },
      { district: { contains: search } },
      { area: { contains: search } },
    ];
  }

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: {
        orders: {
          where: { orderStatus: { notIn: ['CANCELLED', 'RETURNED'] } },
          select: {
            totalAmount: true,
            dueAmount: true,
          },
        },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  const items = customers.map((c) => {
    let totalPurchasePaisa = 0n;
    let totalDuePaisa = 0n;
    for (const o of c.orders) {
      totalPurchasePaisa += toPaisa(o.totalAmount);
      totalDuePaisa += toPaisa(o.dueAmount);
    }
    const { orders, ...rest } = c;
    return {
      ...rest,
      totalOrders: orders.length,
      totalPurchaseAmount: fromPaisa(totalPurchasePaisa),
      totalDue: fromPaisa(totalDuePaisa),
    };
  });

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function getCustomer(shopId, idRaw) {
  const id = parseBigIntId(idRaw, 'customer ID');
  const customer = await prisma.customer.findFirst({
    where: { id, shopId },
    include: {
      orders: {
        orderBy: { orderDate: 'desc' },
        include: {
          items: true,
        },
      },
    },
  });

  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  let totalPurchasePaisa = 0n;
  let totalPaidPaisa = 0n;
  let totalDuePaisa = 0n;
  let activeOrders = 0;
  const itemAgg = new Map();

  for (const o of customer.orders) {
    if (!['CANCELLED', 'RETURNED'].includes(o.orderStatus)) {
      activeOrders += 1;
      totalPurchasePaisa += toPaisa(o.totalAmount);
      totalPaidPaisa += toPaisa(o.advanceAmount);
      totalDuePaisa += toPaisa(o.dueAmount);

      for (const item of o.items || []) {
        const key = `${item.productId || 'custom'}:${item.variantId || 'base'}:${item.productName}`;
        if (!itemAgg.has(key)) {
          itemAgg.set(key, {
            productName: item.productName,
            variantLabel: item.variantLabel || null,
            totalQuantity: 0,
            totalSpentPaisa: 0n,
          });
        }
        const entry = itemAgg.get(key);
        entry.totalQuantity += item.quantity;
        entry.totalSpentPaisa += toPaisa(item.totalPrice);
      }
    }
  }

  const purchasedItems = Array.from(itemAgg.values())
    .sort((a, b) => b.totalQuantity - a.totalQuantity)
    .map((p) => ({
      productName: p.productName,
      variantLabel: p.variantLabel,
      totalQuantity: p.totalQuantity,
      totalSpent: fromPaisa(p.totalSpentPaisa),
    }));

  return {
    ...customer,
    purchasedItems,
    summary: {
      totalOrders: customer.orders.length,
      activeOrders,
      isRepeatBuyer: activeOrders >= 2,
      lastOrderDate: customer.orders[0]?.orderDate || null,
      totalPurchaseAmount: fromPaisa(totalPurchasePaisa),
      totalPaid: fromPaisa(totalPaidPaisa),
      totalDue: fromPaisa(totalDuePaisa),
    },
  };
}

export async function createCustomer(shopId, userId, input) {
  if (!input.allowDuplicate) {
    const duplicates = await findDuplicateCustomersByPhone(shopId, input.phone);
    if (duplicates.length > 0) {
      throw new AppError(
        `A customer with phone "${input.phone}" already exists (${duplicates[0].name})`,
        409,
        [{ field: 'phone', message: 'Duplicate phone number in this shop', duplicate: duplicates[0] }]
      );
    }
  }

  const customer = await prisma.customer.create({
    data: {
      shopId,
      name: input.name,
      phone: input.phone,
      alternativePhone: input.alternativePhone || null,
      address: input.address || null,
      district: input.district || null,
      area: input.area || null,
    },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'CUSTOMER_CREATED',
    entityType: 'Customer',
    entityId: customer.id,
  });

  return customer;
}

export async function updateCustomer(shopId, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'customer ID');
  const existing = await prisma.customer.findFirst({
    where: { id, shopId },
  });
  if (!existing) {
    throw new AppError('Customer not found', 404);
  }

  if (input.phone && !input.allowDuplicate) {
    const duplicates = await findDuplicateCustomersByPhone(shopId, input.phone, id);
    if (duplicates.length > 0) {
      throw new AppError(
        `Another customer with phone "${input.phone}" already exists (${duplicates[0].name})`,
        409,
        [{ field: 'phone', message: 'Duplicate phone number in this shop', duplicate: duplicates[0] }]
      );
    }
  }

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.phone !== undefined && { phone: input.phone }),
      ...(input.alternativePhone !== undefined && { alternativePhone: input.alternativePhone || null }),
      ...(input.address !== undefined && { address: input.address || null }),
      ...(input.district !== undefined && { district: input.district || null }),
      ...(input.area !== undefined && { area: input.area || null }),
    },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'CUSTOMER_UPDATED',
    entityType: 'Customer',
    entityId: id,
  });

  return updated;
}

export async function listCustomerOrders(shopId, idRaw, query) {
  const customerId = parseBigIntId(idRaw, 'customer ID');
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, shopId },
  });
  if (!existing) {
    throw new AppError('Customer not found', 404);
  }

  const { page, limit, skip } = parsePagination(query);
  const where = { shopId, customerId };

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { orderDate: 'desc' },
      skip,
      take: limit,
      include: {
        items: true,
        payments: true,
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}
