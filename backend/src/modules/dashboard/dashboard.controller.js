import { sendSuccess } from '../../utils/response.js';
import * as service from './dashboard.service.js';

export async function summary(req, res, next) {
  try {
    const data = await service.getDashboardSummary(req.shop);
    return sendSuccess(res, data, 'Dashboard summary fetched');
  } catch (err) {
    return next(err);
  }
}

export async function salesChart(req, res, next) {
  try {
    const data = await service.getSalesChart(req.shop.id, req.query);
    return sendSuccess(res, data, 'Sales chart fetched');
  } catch (err) {
    return next(err);
  }
}
