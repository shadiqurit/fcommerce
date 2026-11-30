import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';
import { recordAuditLog } from '../../utils/audit.js';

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
        select: {
          id: true,
          orderNumber: true,
          invoiceNumber: true,
          orderDate: true,
          totalAmount: true,
          dueAmount: true,
          orderStatus: true,
          paymentStatus: true,
        },
      },
    },
  });

  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  let totalPurchasePaisa = 0n;
  let totalDuePaisa = 0n;
  for (const o of customer.orders) {
    if (!['CANCELLED', 'RETURNED'].includes(o.orderStatus)) {
      totalPurchasePaisa += toPaisa(o.totalAmount);
      totalDuePaisa += toPaisa(o.dueAmount);
    }
  }

  return {
    ...customer,
    summary: {
      totalOrders: customer.orders.length,
      totalPurchaseAmount: fromPaisa(totalPurchasePaisa),
      totalDue: fromPaisa(totalDuePaisa),
    },
  };
}

export async function createCustomer(shopId, userId, input) {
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
