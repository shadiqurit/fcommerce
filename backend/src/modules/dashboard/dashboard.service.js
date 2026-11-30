import { prisma } from '../../config/prisma.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';

function getDhakaDayRange(date = new Date()) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function getDhakaMonthRange(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

function decToFixed(val) {
  if (!val) return '0.00';
  return fromPaisa(toPaisa(val.toString()));
}

export async function getDashboardSummary(shop) {
  const shopId = shop.id;
  const threshold = shop.lowStockThreshold ?? 5;
  const today = getDhakaDayRange();
  const month = getDhakaMonthRange();

  const activeOrderFilter = {
    shopId,
    orderStatus: { notIn: ['CANCELLED', 'RETURNED'] },
  };

  const [
    totalOrders,
    todayOrders,
    pendingOrders,
    deliveredOrders,
    cancelledOrders,
    returnedOrders,
    todayOrderValueAgg,
    monthlyOrderValueAgg,
    totalOrderValueAgg,
    totalDueAgg,
    totalPaymentsAgg,
    todayPaymentsAgg,
    monthlyPaymentsAgg,
    monthlyExpensesAgg,
    lowStockCount,
    recentOrders,
    lowStockProducts,
  ] = await Promise.all([
    prisma.order.count({ where: { shopId } }),
    prisma.order.count({
      where: { shopId, orderDate: { gte: today.start, lte: today.end } },
    }),
    prisma.order.count({ where: { shopId, orderStatus: 'PENDING' } }),
    prisma.order.count({ where: { shopId, orderStatus: 'DELIVERED' } }),
    prisma.order.count({ where: { shopId, orderStatus: 'CANCELLED' } }),
    prisma.order.count({ where: { shopId, orderStatus: 'RETURNED' } }),
    prisma.order.aggregate({
      where: { ...activeOrderFilter, orderDate: { gte: today.start, lte: today.end } },
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: { ...activeOrderFilter, orderDate: { gte: month.start, lte: month.end } },
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: activeOrderFilter,
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: activeOrderFilter,
      _sum: { dueAmount: true },
    }),
    prisma.payment.aggregate({
      where: { shopId },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: { shopId, paymentDate: { gte: today.start, lte: today.end } },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: { shopId, paymentDate: { gte: month.start, lte: month.end } },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { shopId, expenseDate: { gte: month.start, lte: month.end } },
      _sum: { amount: true },
    }),
    prisma.product.count({
      where: { shopId, isActive: true, stockQuantity: { lte: threshold } },
    }),
    prisma.order.findMany({
      where: { shopId },
      include: { customer: { select: { id: true, name: true, phone: true } } },
      orderBy: [{ orderDate: 'desc' }, { id: 'desc' }],
      take: 6,
    }),
    prisma.product.findMany({
      where: { shopId, isActive: true, stockQuantity: { lte: threshold } },
      orderBy: { stockQuantity: 'asc' },
      take: 6,
    }),
  ]);

  return {
    counts: {
      totalOrders,
      todayOrders,
      pendingOrders,
      deliveredOrders,
      cancelledOrders,
      returnedOrders,
      lowStockProducts: lowStockCount,
    },
    financials: {
      todayOrderValue: decToFixed(todayOrderValueAgg._sum.totalAmount),
      monthlyOrderValue: decToFixed(monthlyOrderValueAgg._sum.totalAmount),
      totalOrderValue: decToFixed(totalOrderValueAgg._sum.totalAmount),
      todayCollectedPayments: decToFixed(todayPaymentsAgg._sum.amount),
      monthlyCollectedPayments: decToFixed(monthlyPaymentsAgg._sum.amount),
      totalCollectedPayments: decToFixed(totalPaymentsAgg._sum.amount),
      totalOutstandingDue: decToFixed(totalDueAgg._sum.dueAmount),
      monthlyExpenses: decToFixed(monthlyExpensesAgg._sum.amount),
    },
    recentOrders,
    lowStockProducts,
  };
}

export async function getSalesChart(shopId, query) {
  const days = Math.min(90, Math.max(7, parseInt(query.days, 10) || 14));
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);

  const [orders, payments] = await Promise.all([
    prisma.order.findMany({
      where: {
        shopId,
        orderStatus: { notIn: ['CANCELLED', 'RETURNED'] },
        orderDate: { gte: startDate, lte: endDate },
      },
      select: { orderDate: true, totalAmount: true },
    }),
    prisma.payment.findMany({
      where: {
        shopId,
        paymentDate: { gte: startDate, lte: endDate },
      },
      select: { paymentDate: true, amount: true },
    }),
  ]);

  const buckets = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { date: key, orderCount: 0, orderValuePaisa: 0n, collectedPaisa: 0n });
  }

  for (const o of orders) {
    const key = new Date(o.orderDate).toISOString().slice(0, 10);
    const b = buckets.get(key);
    if (b) {
      b.orderCount += 1;
      b.orderValuePaisa += toPaisa(o.totalAmount);
    }
  }

  for (const p of payments) {
    const key = new Date(p.paymentDate).toISOString().slice(0, 10);
    const b = buckets.get(key);
    if (b) {
      b.collectedPaisa += toPaisa(p.amount);
    }
  }

  return Array.from(buckets.values()).map((b) => ({
    date: b.date,
    orderCount: b.orderCount,
    orderValue: fromPaisa(b.orderValuePaisa),
    collectedPayments: fromPaisa(b.collectedPaisa),
  }));
}
