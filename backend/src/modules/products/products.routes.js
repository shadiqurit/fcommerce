import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './products.controller.js';
import { createProductSchema, updateProductSchema } from './products.validation.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.list);
router.get('/low-stock', controller.lowStock);
router.post('/', validate(createProductSchema), controller.create);
router.get('/:id', controller.getOne);
router.put('/:id', validate(updateProductSchema), controller.update);
router.delete('/:id', controller.remove);

export default router;
