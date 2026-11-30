import { prisma } from '../../config/prisma.js';
import { fromPaisa, toPaisa } from '../../utils/money.js';

function parseDateRange(query) {
  const now = new Date();
  const dateFrom = query.dateFrom
    ? new Date(query.dateFrom)
    : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const dateTo = query.dateTo ? new Date(query.dateTo) : new Date(now);
  if (query.dateTo && query.dateTo.length === 10) {
    dateTo.setHours(23, 59, 59, 999);
  }
  return { dateFrom, dateTo };
}

export async function getSalesReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);
  const groupBy = query.groupBy === 'monthly' ? 'monthly' : 'daily';

  const [orders, payments, expenses, costAgg] = await Promise.all([
    prisma.order.findMany({
      where: {
        shopId,
        orderDate: { gte: dateFrom, lte: dateTo },
      },
      select: {
        orderDate: true,
        orderStatus: true,
        subtotal: true,
        discount: true,
        deliveryCharge: true,
        totalAmount: true,
        dueAmount: true,
      },
    }),
    prisma.payment.findMany({
      where: {
        shopId,
        paymentDate: { gte: dateFrom, lte: dateTo },
      },
      select: { paymentDate: true, amount: true },
    }),
    prisma.expense.findMany({
      where: {
        shopId,
        expenseDate: { gte: dateFrom, lte: dateTo },
      },
      select: { expenseDate: true, amount: true },
    }),
    prisma.orderItem.aggregate({
      where: {
        order: {
          shopId,
          orderStatus: { notIn: ['CANCELLED', 'RETURNED'] },
          orderDate: { gte: dateFrom, lte: dateTo },
        },
      },
      _sum: { totalCost: true },
    }),
  ]);

  let activeOrders = 0;
  let cancelledOrders = 0;
  let returnedOrders = 0;
  let orderValuePaisa = 0n;
  let discountPaisa = 0n;
  let deliveryPaisa = 0n;
  let outstandingDuePaisa = 0n;
  let cancelledValuePaisa = 0n;

  const seriesMap = new Map();
  const keyFor = (d) => {
    const iso = new Date(d).toISOString();
    return groupBy === 'monthly' ? iso.slice(0, 7) : iso.slice(0, 10);
  };

  const ensureBucket = (key) => {
    if (!seriesMap.has(key)) {
      seriesMap.set(key, {
        period: key,
        orderCount: 0,
        orderValuePaisa: 0n,
        collectedPaisa: 0n,
        expensePaisa: 0n,
      });
    }
    return seriesMap.get(key);
  };

  for (const o of orders) {
    if (o.orderStatus === 'CANCELLED') {
      cancelledOrders += 1;
      cancelledValuePaisa += toPaisa(o.totalAmount);
      continue;
    }
    if (o.orderStatus === 'RETURNED') {
      returnedOrders += 1;
      cancelledValuePaisa += toPaisa(o.totalAmount);
      continue;
    }
    activeOrders += 1;
    const total = toPaisa(o.totalAmount);
    orderValuePaisa += total;
    discountPaisa += toPaisa(o.discount);
    deliveryPaisa += toPaisa(o.deliveryCharge);
    outstandingDuePaisa += toPaisa(o.dueAmount);

    const bucket = ensureBucket(keyFor(o.orderDate));
    bucket.orderCount += 1;
    bucket.orderValuePaisa += total;
  }

  let collectedPaymentsPaisa = 0n;
  for (const p of payments) {
    const amt = toPaisa(p.amount);
    collectedPaymentsPaisa += amt;
    const bucket = ensureBucket(keyFor(p.paymentDate));
    bucket.collectedPaisa += amt;
  }

  let totalExpensesPaisa = 0n;
  for (const e of expenses) {
    const amt = toPaisa(e.amount);
    totalExpensesPaisa += amt;
    const bucket = ensureBucket(keyFor(e.expenseDate));
    bucket.expensePaisa += amt;
  }

  const breakdown = Array.from(seriesMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((b) => ({
      period: b.period,
      orderCount: b.orderCount,
      orderValue: fromPaisa(b.orderValuePaisa),
      collectedPayments: fromPaisa(b.collectedPaisa),
      expenses: fromPaisa(b.expensePaisa),
    }));

  const totalCostPaisa = toPaisa(costAgg._sum.totalCost?.toString() || '0');
  const netProductSalesPaisa = orderValuePaisa - deliveryPaisa;
  const grossProfitPaisa = netProductSalesPaisa - totalCostPaisa;
  const netProfitPaisa = grossProfitPaisa - totalExpensesPaisa;

  return {
    range: { dateFrom, dateTo, groupBy },
    summary: {
      activeOrders,
      cancelledOrders,
      returnedOrders,
      orderValue: fromPaisa(orderValuePaisa),
      collectedPayments: fromPaisa(collectedPaymentsPaisa),
      outstandingReceivables: fromPaisa(outstandingDuePaisa),
      cancelledOrReturnedValue: fromPaisa(cancelledValuePaisa),
      totalDiscount: fromPaisa(discountPaisa),
      totalDeliveryCharge: fromPaisa(deliveryPaisa),
      totalCost: fromPaisa(totalCostPaisa),
      grossProfit: fromPaisa(grossProfitPaisa),
      totalExpenses: fromPaisa(totalExpensesPaisa),
      netProfit: fromPaisa(netProfitPaisa),
      netCashFlow: fromPaisa(collectedPaymentsPaisa - totalExpensesPaisa),
    },
    breakdown,
  };
}

export async function getOrdersStatusReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);

  const grouped = await prisma.order.groupBy({
    by: ['orderStatus'],
    where: {
      shopId,
      orderDate: { gte: dateFrom, lte: dateTo },
    },
    _count: { id: true },
    _sum: { totalAmount: true, dueAmount: true },
  });

  return {
    range: { dateFrom, dateTo },
    statuses: grouped.map((g) => ({
      orderStatus: g.orderStatus,
      orderCount: g._count.id,
      orderValue: g._sum.totalAmount ? fromPaisa(toPaisa(g._sum.totalAmount.toString())) : '0.00',
      outstandingDue: g._sum.dueAmount ? fromPaisa(toPaisa(g._sum.dueAmount.toString())) : '0.00',
    })),
  };
}

export async function getPaymentsReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);

  const grouped = await prisma.payment.groupBy({
    by: ['paymentMethod'],
    where: {
      shopId,
      paymentDate: { gte: dateFrom, lte: dateTo },
    },
    _count: { id: true },
    _sum: { amount: true },
  });

  let totalPaisa = 0n;
  const methods = grouped.map((g) => {
    const amtPaisa = g._sum.amount ? toPaisa(g._sum.amount.toString()) : 0n;
    totalPaisa += amtPaisa;
    return {
      paymentMethod: g.paymentMethod,
      transactionCount: g._count.id,
      totalCollected: fromPaisa(amtPaisa),
    };
  });

  return {
    range: { dateFrom, dateTo },
    totalCollected: fromPaisa(totalPaisa),
    methods,
  };
}

export async function getProductsSalesReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);

  const items = await prisma.orderItem.findMany({
    where: {
      order: {
        shopId,
        orderStatus: { notIn: ['CANCELLED', 'RETURNED'] },
        orderDate: { gte: dateFrom, lte: dateTo },
      },
    },
    select: {
      productId: true,
      productName: true,
      variantLabel: true,
      quantity: true,
      totalPrice: true,
      totalCost: true,
    },
  });

  const map = new Map();
  for (const item of items) {
    const key = item.productId
      ? `P:${item.productId}:${item.variantLabel || ''}`
      : `C:${item.productName}`;
    if (!map.has(key)) {
      map.set(key, {
        productId: item.productId,
        productName: item.variantLabel ? `${item.productName} (${item.variantLabel})` : item.productName,
        quantitySold: 0,
        revenuePaisa: 0n,
        costPaisa: 0n,
      });
    }
    const entry = map.get(key);
    entry.quantitySold += item.quantity;
    entry.revenuePaisa += toPaisa(item.totalPrice);
    entry.costPaisa += toPaisa(item.totalCost || 0);
  }

  const products = Array.from(map.values())
    .sort((a, b) => Number(b.revenuePaisa - a.revenuePaisa))
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      quantitySold: p.quantitySold,
      orderValue: fromPaisa(p.revenuePaisa),
      totalCost: fromPaisa(p.costPaisa),
      grossProfit: fromPaisa(p.revenuePaisa - p.costPaisa),
    }));

  return {
    range: { dateFrom, dateTo },
    products,
  };
}

export async function getCustomersReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);

  const orders = await prisma.order.findMany({
    where: {
      shopId,
      orderStatus: { notIn: ['CANCELLED', 'RETURNED'] },
      orderDate: { gte: dateFrom, lte: dateTo },
    },
    include: {
      customer: { select: { id: true, name: true, phone: true, district: true } },
    },
  });

  const map = new Map();
  for (const o of orders) {
    const key = o.customerId.toString();
    if (!map.has(key)) {
      map.set(key, {
        customer: o.customer,
        orderCount: 0,
        orderValuePaisa: 0n,
        duePaisa: 0n,
      });
    }
    const entry = map.get(key);
    entry.orderCount += 1;
    entry.orderValuePaisa += toPaisa(o.totalAmount);
    entry.duePaisa += toPaisa(o.dueAmount);
  }

  const customers = Array.from(map.values())
    .sort((a, b) => Number(b.orderValuePaisa - a.orderValuePaisa))
    .map((c) => ({
      ...c.customer,
      orderCount: c.orderCount,
      orderValue: fromPaisa(c.orderValuePaisa),
      outstandingDue: fromPaisa(c.duePaisa),
    }));

  return {
    range: { dateFrom, dateTo },
    customers,
  };
}

export async function getExpensesReport(shopId, query) {
  const { dateFrom, dateTo } = parseDateRange(query);

  const grouped = await prisma.expense.groupBy({
    by: ['category'],
    where: {
      shopId,
      expenseDate: { gte: dateFrom, lte: dateTo },
    },
    _count: { id: true },
    _sum: { amount: true },
  });

  let totalPaisa = 0n;
  const categories = grouped.map((g) => {
    const amt = g._sum.amount ? toPaisa(g._sum.amount.toString()) : 0n;
    totalPaisa += amt;
    return {
      category: g.category,
      count: g._count.id,
      totalAmount: fromPaisa(amt),
    };
  });

  return {
    range: { dateFrom, dateTo },
    totalExpenses: fromPaisa(totalPaisa),
    categories,
  };
}
