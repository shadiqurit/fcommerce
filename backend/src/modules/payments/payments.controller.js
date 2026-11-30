import { sendSuccess } from '../../utils/response.js';
import * as service from './payments.service.js';

export async function list(req, res, next) {
  try {
    const { items, meta } = await service.listPayments(req.shop.id, req.query);
    return sendSuccess(res, items, 'Payments fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function listForOrder(req, res, next) {
  try {
    const result = await service.listOrderPayments(req.shop.id, req.params.id);
    return sendSuccess(res, result, 'Order payments fetched');
  } catch (err) {
    return next(err);
  }
}

export async function createForOrder(req, res, next) {
  try {
    const result = await service.addOrderPayment(req.shop.id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, result, 'Payment recorded successfully', 201);
  } catch (err) {
    return next(err);
  }
}
