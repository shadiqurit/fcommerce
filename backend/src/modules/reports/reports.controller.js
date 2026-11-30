import { sendSuccess } from '../../utils/response.js';
import * as service from './reports.service.js';

export async function sales(req, res, next) {
  try {
    const data = await service.getSalesReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Sales report fetched');
  } catch (err) {
    return next(err);
  }
}

export async function orders(req, res, next) {
  try {
    const data = await service.getOrdersStatusReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Orders report fetched');
  } catch (err) {
    return next(err);
  }
}

export async function payments(req, res, next) {
  try {
    const data = await service.getPaymentsReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Payments report fetched');
  } catch (err) {
    return next(err);
  }
}

export async function products(req, res, next) {
  try {
    const data = await service.getProductsSalesReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Products sales report fetched');
  } catch (err) {
    return next(err);
  }
}

export async function customers(req, res, next) {
  try {
    const data = await service.getCustomersReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Customers report fetched');
  } catch (err) {
    return next(err);
  }
}

export async function expenses(req, res, next) {
  try {
    const data = await service.getExpensesReport(req.shop.id, req.query);
    return sendSuccess(res, data, 'Expenses report fetched');
  } catch (err) {
    return next(err);
  }
}
