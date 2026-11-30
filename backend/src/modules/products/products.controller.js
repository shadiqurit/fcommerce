import { sendSuccess } from '../../utils/response.js';
import * as service from './products.service.js';

export async function list(req, res, next) {
  try {
    const { items, meta } = await service.listProducts(req.shop, req.query);
    return sendSuccess(res, items, 'Products fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function lowStock(req, res, next) {
  try {
    const items = await service.listLowStockProducts(req.shop, req.query);
    return sendSuccess(res, items, 'Low stock products fetched');
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const product = await service.getProduct(req.shop.id, req.params.id);
    return sendSuccess(res, product, 'Product fetched');
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const product = await service.createProduct(req.shop.id, req.user.id, req.body, req.plan);
    return sendSuccess(res, product, 'Product created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const product = await service.updateProduct(req.shop.id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, product, 'Product updated');
  } catch (err) {
    return next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const product = await service.archiveProduct(req.shop.id, req.user.id, req.params.id);
    return sendSuccess(res, product, 'Product archived');
  } catch (err) {
    return next(err);
  }
}
