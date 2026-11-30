import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './orders.controller.js';
import * as paymentsController from '../payments/payments.controller.js';
import { createPaymentSchema } from '../payments/payments.validation.js';
import {
  createOrderSchema,
  importOrdersCsvSchema,
  updateOrderSchema,
  updateOrderStatusSchema,
} from './orders.validation.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.list);
router.get('/export', controller.exportCsv);
router.post('/import', validate(importOrdersCsvSchema), controller.importCsv);
router.post('/', validate(createOrderSchema), controller.create);
router.get('/:id', controller.getOne);
router.put('/:id', validate(updateOrderSchema), controller.update);
router.patch('/:id/status', validate(updateOrderStatusSchema), controller.updateStatus);
router.get('/:id/invoice', controller.invoice);
router.get('/:id/payments', paymentsController.listForOrder);
router.post('/:id/payments', validate(createPaymentSchema), paymentsController.createForOrder);

export default router;
