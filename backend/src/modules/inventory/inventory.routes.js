import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './inventory.controller.js';
import { stockAdjustmentSchema } from './inventory.validation.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.summary);
router.get('/movements', controller.movements);
router.post('/adjustments', validate(stockAdjustmentSchema), controller.adjust);

export default router;
