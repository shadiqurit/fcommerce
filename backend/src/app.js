import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { AppError, sendSuccess } from './utils/response.js';
import { COURIER_PROVIDERS } from './modules/couriers/courier.registry.js';
import { PLAN_CATALOG } from './config/plans.js';

import authRoutes from './modules/auth/auth.routes.js';
import shopsRoutes from './modules/shops/shops.routes.js';
import productsRoutes from './modules/products/products.routes.js';
import customersRoutes from './modules/customers/customers.routes.js';
import ordersRoutes from './modules/orders/orders.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import expensesRoutes from './modules/expenses/expenses.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';

export function createApp() {
  const app = express();

  // Trust first reverse proxy (Nginx) so req.ip & rate-limiting work accurately in production
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin) || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        return callback(new AppError('Origin not allowed by CORS', 403));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req, res) => {
    return sendSuccess(res, {
      service: 'PicoF-Commerce API',
      status: 'healthy',
      timezone: env.tz,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/couriers', (_req, res) => {
    return sendSuccess(res, COURIER_PROVIDERS, 'Courier providers fetched');
  });

  app.get('/api/plans', (_req, res) => {
    return sendSuccess(res, Object.values(PLAN_CATALOG), 'SaaS plans fetched');
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/shops', shopsRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/customers', customersRoutes);
  app.use('/api/orders', ordersRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/expenses', expensesRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
