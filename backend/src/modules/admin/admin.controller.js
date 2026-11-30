import { sendSuccess } from '../../utils/response.js';
import * as service from './admin.service.js';

export async function overview(_req, res, next) {
  try {
    const data = await service.getPlatformOverview();
    return sendSuccess(res, data, 'Platform overview fetched');
  } catch (err) {
    return next(err);
  }
}

export async function users(req, res, next) {
  try {
    const { items, meta } = await service.listAllUsers(req.query);
    return sendSuccess(res, items, 'Users fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function toggleSuperAdmin(req, res, next) {
  try {
    const data = await service.toggleUserSuperAdmin(
      req.user.id,
      req.params.id,
      req.body.isSuperAdmin
    );
    return sendSuccess(res, data, 'User role updated');
  } catch (err) {
    return next(err);
  }
}

export async function shops(req, res, next) {
  try {
    const { items, meta } = await service.listAllShops(req.query);
    return sendSuccess(res, items, 'Shops fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function updateSubscription(req, res, next) {
  try {
    const data = await service.upsertShopSubscription(req.user.id, req.params.id, req.body);
    return sendSuccess(res, data, 'Shop subscription updated');
  } catch (err) {
    return next(err);
  }
}
