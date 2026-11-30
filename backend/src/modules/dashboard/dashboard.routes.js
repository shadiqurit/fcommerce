import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import * as controller from './dashboard.controller.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/summary', controller.summary);
router.get('/sales-chart', controller.salesChart);

export default router;
