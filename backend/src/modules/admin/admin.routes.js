import { Router } from 'express';
import { authenticate, requireSuperAdmin } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './admin.controller.js';
import { toggleSuperAdminSchema, updateSubscriptionSchema } from './admin.validation.js';

const router = Router();

router.use(authenticate, requireSuperAdmin);

router.get('/overview', controller.overview);
router.get('/users', controller.users);
router.patch('/users/:id/super-admin', validate(toggleSuperAdminSchema), controller.toggleSuperAdmin);
router.get('/shops', controller.shops);
router.put('/shops/:id/subscription', validate(updateSubscriptionSchema), controller.updateSubscription);

export default router;
