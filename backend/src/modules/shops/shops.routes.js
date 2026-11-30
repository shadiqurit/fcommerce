import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './shops.controller.js';
import { createShopSchema, updateShopSchema } from './shops.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', controller.list);
router.post('/', validate(createShopSchema), controller.create);
router.get('/:id', controller.getOne);
router.put('/:id', validate(updateShopSchema), controller.update);
router.post('/:id/switch', controller.switchShop);

export default router;
