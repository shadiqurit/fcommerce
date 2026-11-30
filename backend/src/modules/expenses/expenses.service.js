import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function listExpenses(shopId, query) {
  const { page, limit, skip } = parsePagination(query);
  const where = { shopId };

  if (query.category) {
    where.category = query.category;
  }
  if (query.dateFrom || query.dateTo) {
    where.expenseDate = {};
    if (query.dateFrom) where.expenseDate.gte = new Date(query.dateFrom);
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      if (query.dateTo.length === 10) end.setHours(23, 59, 59, 999);
      where.expenseDate.lte = end;
    }
  }
  const search = (query.search || '').trim();
  if (search) {
    where.OR = [
      { expenseTitle: { contains: search } },
      { category: { contains: search } },
      { note: { contains: search } },
    ];
  }

  const [items, total, agg] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [{ expenseDate: 'desc' }, { id: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.expense.count({ where }),
    prisma.expense.aggregate({
      where,
      _sum: { amount: true },
    }),
  ]);

  return {
    items,
    meta: {
      ...buildPaginationMeta(total, page, limit),
      totalAmount: agg._sum.amount ? agg._sum.amount.toFixed(2) : '0.00',
    },
  };
}

export async function createExpense(shopId, userId, input) {
  const expense = await prisma.expense.create({
    data: {
      shopId,
      expenseTitle: input.expenseTitle,
      category: input.category,
      amount: input.amount,
      expenseDate: input.expenseDate ? new Date(input.expenseDate) : new Date(),
      note: input.note || null,
    },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'EXPENSE_CREATED',
    entityType: 'Expense',
    entityId: expense.id,
  });

  return expense;
}

export async function updateExpense(shopId, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'expense ID');
  const existing = await prisma.expense.findFirst({ where: { id, shopId } });
  if (!existing) {
    throw new AppError('Expense not found', 404);
  }

  const updated = await prisma.expense.update({
    where: { id },
    data: {
      ...(input.expenseTitle !== undefined && { expenseTitle: input.expenseTitle }),
      ...(input.category !== undefined && { category: input.category }),
      ...(input.amount !== undefined && { amount: input.amount }),
      ...(input.expenseDate !== undefined && { expenseDate: new Date(input.expenseDate) }),
      ...(input.note !== undefined && { note: input.note || null }),
    },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'EXPENSE_UPDATED',
    entityType: 'Expense',
    entityId: id,
  });

  return updated;
}

export async function deleteExpense(shopId, userId, idRaw) {
  const id = parseBigIntId(idRaw, 'expense ID');
  const existing = await prisma.expense.findFirst({ where: { id, shopId } });
  if (!existing) {
    throw new AppError('Expense not found', 404);
  }

  await prisma.expense.delete({ where: { id } });

  await recordAuditLog({
    shopId,
    userId,
    action: 'EXPENSE_DELETED',
    entityType: 'Expense',
    entityId: id,
  });

  return { id };
}
