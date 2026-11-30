import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import * as controller from './auth.controller.js';
import { loginSchema, registerSchema, updateProfileSchema } from './auth.validation.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), controller.register);
router.post('/login', authRateLimiter, validate(loginSchema), controller.login);
router.post('/logout', authenticate, controller.logout);
router.get('/me', authenticate, controller.me);
router.put('/me', authenticate, validate(updateProfileSchema), controller.updateMe);

export default router;
