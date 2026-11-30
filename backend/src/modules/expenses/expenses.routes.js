import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireActiveShop } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './expenses.controller.js';
import { createExpenseSchema, updateExpenseSchema } from './expenses.validation.js';

const router = Router();

router.use(authenticate, requireActiveShop);

router.get('/', controller.list);
router.post('/', validate(createExpenseSchema), controller.create);
router.put('/:id', validate(updateExpenseSchema), controller.update);
router.delete('/:id', controller.remove);

export default router;
