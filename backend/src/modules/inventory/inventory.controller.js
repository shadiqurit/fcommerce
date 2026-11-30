import { sendSuccess } from '../../utils/response.js';
import * as service from './inventory.service.js';

export async function summary(req, res, next) {
  try {
    const data = await service.getInventorySummary(req.shop, req.query);
    return sendSuccess(res, data, 'Inventory summary fetched');
  } catch (err) {
    return next(err);
  }
}

export async function movements(req, res, next) {
  try {
    const { items, meta } = await service.listInventoryMovements(req.shop.id, req.query);
    return sendSuccess(res, items, 'Inventory movements fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function adjust(req, res, next) {
  try {
    const movement = await service.createStockAdjustment(req.shop.id, req.user.id, req.body);
    return sendSuccess(res, movement, 'Stock adjusted successfully', 201);
  } catch (err) {
    return next(err);
  }
}
