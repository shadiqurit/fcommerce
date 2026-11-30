import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop, requirePlanFeature } from '../../middleware/tenant.js';
import * as controller from './reports.controller.js';

const router = Router();

router.use(authenticate, requireActiveShop, requirePlanFeature('reports'));

router.get('/sales', controller.sales);
router.get('/orders', controller.orders);
router.get('/payments', controller.payments);
router.get('/products', controller.products);
router.get('/customers', controller.customers);
router.get('/expenses', controller.expenses);

export default router;
