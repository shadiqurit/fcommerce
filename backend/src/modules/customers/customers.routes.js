import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './customers.controller.js';
import { createCustomerSchema, updateCustomerSchema } from './customers.validation.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.list);
router.get('/check-duplicate', controller.checkDuplicate);
router.post('/', validate(createCustomerSchema), controller.create);
router.get('/:id', controller.getOne);
router.put('/:id', validate(updateCustomerSchema), controller.update);
router.get('/:id/orders', controller.getOrders);

export default router;
