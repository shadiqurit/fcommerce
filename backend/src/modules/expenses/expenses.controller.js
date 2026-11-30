import { sendSuccess } from '../../utils/response.js';
import * as service from './expenses.service.js';

export async function list(req, res, next) {
  try {
    const { items, meta } = await service.listExpenses(req.shop.id, req.query);
    return sendSuccess(res, items, 'Expenses fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const expense = await service.createExpense(req.shop.id, req.user.id, req.body);
    return sendSuccess(res, expense, 'Expense created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const expense = await service.updateExpense(req.shop.id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, expense, 'Expense updated');
  } catch (err) {
    return next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await service.deleteExpense(req.shop.id, req.user.id, req.params.id);
    return sendSuccess(res, result, 'Expense deleted');
  } catch (err) {
    return next(err);
  }
}
