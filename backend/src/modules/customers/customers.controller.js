import { sendSuccess } from '../../utils/response.js';
import * as service from './customers.service.js';

export async function checkDuplicate(req, res, next) {
  try {
    const excludeId = req.query.excludeId ? BigInt(req.query.excludeId) : null;
    const duplicates = await service.findDuplicateCustomersByPhone(
      req.shop.id,
      req.query.phone || '',
      excludeId
    );
    return sendSuccess(res, {
      isDuplicate: duplicates.length > 0,
      duplicates,
    });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const { items, meta } = await service.listCustomers(req.shop.id, req.query);
    return sendSuccess(res, items, 'Customers fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const customer = await service.getCustomer(req.shop.id, req.params.id);
    return sendSuccess(res, customer, 'Customer fetched');
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const customer = await service.createCustomer(req.shop.id, req.user.id, req.body);
    return sendSuccess(res, customer, 'Customer created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const customer = await service.updateCustomer(req.shop.id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, customer, 'Customer updated');
  } catch (err) {
    return next(err);
  }
}

export async function getOrders(req, res, next) {
  try {
    const { items, meta } = await service.listCustomerOrders(req.shop.id, req.params.id, req.query);
    return sendSuccess(res, items, 'Customer orders fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}
