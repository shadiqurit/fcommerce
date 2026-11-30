import { sendSuccess } from '../../utils/response.js';
import * as service from './orders.service.js';

export async function list(req, res, next) {
  try {
    const { items, meta } = await service.listOrders(req.shop.id, req.query);
    return sendSuccess(res, items, 'Orders fetched', 200, meta);
  } catch (err) {
    return next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const order = await service.getOrder(req.shop.id, req.params.id);
    return sendSuccess(res, order, 'Order fetched');
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const order = await service.createOrder(req.shop, req.user.id, req.body, req.plan);
    return sendSuccess(res, order, 'Order created successfully', 201);
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const order = await service.updateOrder(req.shop, req.user.id, req.params.id, req.body);
    return sendSuccess(res, order, 'Order updated successfully');
  } catch (err) {
    return next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const order = await service.updateOrderStatus(req.shop, req.user.id, req.params.id, req.body);
    return sendSuccess(res, order, 'Order status updated');
  } catch (err) {
    return next(err);
  }
}

export async function invoice(req, res, next) {
  try {
    const data = await service.getOrderInvoice(req.shop, req.params.id);
    return sendSuccess(res, data, 'Invoice fetched');
  } catch (err) {
    return next(err);
  }
}

export async function exportCsv(req, res, next) {
  try {
    const csv = await service.exportOrdersCsv(req.shop.id, req.query);
    const filename = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

export async function importCsv(req, res, next) {
  try {
    const result = await service.importOrdersCsv(req.shop, req.user.id, req.body.csvText, req.plan);
    return sendSuccess(res, result, `Imported ${result.importedCount} of ${result.totalRows} orders`, 201);
  } catch (err) {
    return next(err);
  }
}
