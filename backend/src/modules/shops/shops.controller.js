import { sendSuccess } from '../../utils/response.js';
import * as shopsService from './shops.service.js';

export async function list(req, res, next) {
  try {
    const shops = await shopsService.listUserShops(req.user.id);
    return sendSuccess(res, shops, 'Shops fetched');
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const shop = await shopsService.createShop(req.user.id, req.body);
    return sendSuccess(res, shop, 'Shop created', 201);
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const shop = await shopsService.getShopForUser(req.user.id, req.params.id);
    return sendSuccess(res, shop, 'Shop fetched');
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const shop = await shopsService.updateShopForUser(req.user.id, req.params.id, req.body);
    return sendSuccess(res, shop, 'Shop updated');
  } catch (err) {
    return next(err);
  }
}

export async function switchShop(req, res, next) {
  try {
    const shop = await shopsService.switchActiveShop(req.user.id, req.params.id);
    return sendSuccess(res, shop, 'Active shop switched');
  } catch (err) {
    return next(err);
  }
}
