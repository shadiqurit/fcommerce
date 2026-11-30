import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import * as controller from './payments.controller.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.list);

export default router;
