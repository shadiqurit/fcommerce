import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';

import { loadEnv, env } from '../src/config/env.js';
import { setPrismaClient } from '../src/config/prisma.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { updateOrderStatus } from '../src/modules/orders/orders.service.js';
import { addOrderPayment } from '../src/modules/payments/payments.service.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';
import { createApp } from '../src/app.js';

const mockPrisma = createInMemoryPrisma();
setPrismaClient(mockPrisma);
const app = createApp();

// ---------------------------------------------------------------------------
// SEC-001: Environment Secret Validation, Strict CORS & 500 Sanitization
// ---------------------------------------------------------------------------

test('SEC-001: loadEnv rejects missing, weak, or placeholder JWT_SECRET in non-test environments', () => {
  // Missing JWT_SECRET when NODE_ENV is omitted (defaults to development)
  assert.throws(
    () => loadEnv({ DATABASE_URL: 'mysql://u:p@127.0.0.1:3306/db' }),
    /Missing required environment variable/
  );

  // Missing CORS_ORIGIN in staging
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: 'staging',
        DATABASE_URL: 'mysql://u:p@127.0.0.1:3306/db',
        JWT_SECRET: 'a'.repeat(48),
      }),
    /CORS_ORIGIN/
  );

  // Former hardcoded dev secret is rejected
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'mysql://u:p@127.0.0.1:3306/db',
        JWT_SECRET: 'dev-only-picof-commerce-secret-change-in-prod',
      }),
    /strong random string/
  );

  // Placeholder secret rejected in staging
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: 'staging',
        DATABASE_URL: 'mysql://u:p@127.0.0.1:3306/db',
        CORS_ORIGIN: 'https://staging.example.com',
        JWT_SECRET: 'change-this-to-a-strong-random-secret-at-least-32-chars',
      }),
    /strong random string/
  );

  // Short secret rejected
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'mysql://u:p@127.0.0.1:3306/db',
        CORS_ORIGIN: 'https://app.example.com',
        JWT_SECRET: 'too-short',
      }),
    /strong random string/
  );

  // Test mode without JWT_SECRET generates ephemeral non-static secrets
  const t1 = loadEnv({ NODE_ENV: 'test' });
  const t2 = loadEnv({ NODE_ENV: 'test' });
  assert.ok(t1.jwtSecret.length >= 64);
  assert.notEqual(t1.jwtSecret, t2.jwtSecret);
});

test('SEC-001: CORS strictly enforces allowlist even when NODE_ENV !== production and disables credentials', async () => {
  const disallowed = await request(app)
    .get('/api/health')
    .set('Origin', 'https://evil.example.com');
  assert.equal(disallowed.status, 403);
  assert.equal(disallowed.headers['access-control-allow-origin'], undefined);
  assert.equal(disallowed.headers['access-control-allow-credentials'], undefined);

  const allowedOrigin = env.corsOrigins[0];
  const allowed = await request(app).get('/api/health').set('Origin', allowedOrigin);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers['access-control-allow-origin'], allowedOrigin);
  assert.equal(allowed.headers['access-control-allow-credentials'], undefined);
});

test('SEC-001: errorHandler hides raw internal error messages in staging and production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'staging';
    let statusCode = null;
    let body = null;
    const fakeRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      },
    };
    const prevError = console.error;
    console.error = () => {};
    try {
      errorHandler(new Error('Sensitive DB host details'), {}, fakeRes, () => {});
    } finally {
      console.error = prevError;
    }
    assert.equal(statusCode, 500);
    assert.equal(body.message, 'Internal server error');
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }
});

// ---------------------------------------------------------------------------
// BIZ-001 & BIZ-002: Concurrency Race Condition Tests (Stock & Payments)
// ---------------------------------------------------------------------------

async function setupShopWithOrder() {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Race Tester',
    email: `race.${unique}@picof.test`,
    password: 'Password@123',
    shopName: `Race Shop ${unique}`,
  });
  assert.equal(reg.status, 201);
  const token = reg.body.data.token;

  const prod = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${token}`)
    .send({
      productName: 'Cotton Panjabi',
      sku: `PAN-${unique}`,
      price: '1000.00',
      stockQuantity: 10,
    });
  assert.equal(prod.status, 201);

  const cust = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Hasan Ali',
      phone: '01711998877',
    });
  assert.equal(cust.status, 201);

  const ord = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({
      customerId: cust.body.data.id,
      items: [{ productId: prod.body.data.id, quantity: 2, unitPrice: '1000.00' }],
      deliveryCharge: '0.00',
      orderStatus: 'PENDING',
    });
  assert.equal(ord.status, 201);

  return {
    token,
    userId: BigInt(reg.body.data.user.id),
    shop: { ...reg.body.data.activeShop, id: BigInt(reg.body.data.activeShop.id) },
    productId: prod.body.data.id,
    orderId: ord.body.data.id,
  };
}

test('BIZ-001: Concurrent CONFIRMED and CANCELLED status transitions never double-deduct or double-restore stock', async () => {
  const { token, userId, shop, productId, orderId } = await setupShopWithOrder();

  // 1. Direct service-level simultaneous Promise.all (true microtask interleaving) on CONFIRMED
  const confirmSettled = await Promise.allSettled(
    Array.from({ length: 5 }, () =>
      updateOrderStatus(shop, userId, orderId, { orderStatus: 'CONFIRMED' })
    )
  );
  const confirmFulfilled = confirmSettled.filter((r) => r.status === 'fulfilled');
  const confirmRejected = confirmSettled.filter((r) => r.status === 'rejected');
  assert.equal(confirmFulfilled.length, 1, 'Exactly one interleaved CONFIRMED transition must succeed');
  assert.equal(confirmRejected.length, 4, 'Other simultaneous CONFIRMED transitions must fail with 409');
  for (const r of confirmRejected) {
    assert.equal(r.reason.statusCode, 409);
  }

  let prod = await request(app)
    .get(`/api/products/${productId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(prod.body.data.stockQuantity, 8, 'Stock must be deducted exactly once (10 -> 8)');

  // 2. Direct service-level simultaneous Promise.all on CANCELLED
  const cancelSettled = await Promise.allSettled(
    Array.from({ length: 5 }, () =>
      updateOrderStatus(shop, userId, orderId, { orderStatus: 'CANCELLED' })
    )
  );
  const cancelFulfilled = cancelSettled.filter((r) => r.status === 'fulfilled');
  const cancelRejected = cancelSettled.filter((r) => r.status === 'rejected');
  assert.equal(cancelFulfilled.length, 1, 'Exactly one interleaved CANCELLED transition must succeed');
  assert.equal(cancelRejected.length, 4, 'Other simultaneous CANCELLED transitions must fail with 409');
  for (const r of cancelRejected) {
    assert.equal(r.reason.statusCode, 409);
  }

  prod = await request(app)
    .get(`/api/products/${productId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(prod.body.data.stockQuantity, 10, 'Stock must be restored exactly once (8 -> 10)');

  // 3. HTTP-level burst of duplicate CANCELLED requests remains idempotent without extra restoration
  const httpCancelBurst = await Promise.all(
    Array.from({ length: 5 }, () =>
      request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ orderStatus: 'CANCELLED' })
    )
  );
  assert.ok(httpCancelBurst.every((r) => r.status === 200 || r.status === 409));

  prod = await request(app)
    .get(`/api/products/${productId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(prod.body.data.stockQuantity, 10, 'Stock must remain 10 after repeated CANCELLED burst');

  const movs = await request(app)
    .get(`/api/inventory/movements?productId=${productId}`)
    .set('Authorization', `Bearer ${token}`);
  const saleMovs = movs.body.data.filter((m) => m.movementType === 'SALE');
  const returnMovs = movs.body.data.filter((m) => m.movementType === 'SALE_RETURN');
  assert.equal(saleMovs.length, 1, 'Exactly one SALE movement should exist');
  assert.equal(returnMovs.length, 1, 'Exactly one SALE_RETURN movement should exist');
});

test('BIZ-002: Concurrent payment submissions never overpay or desynchronize order ledger', async () => {
  const { token, userId, shop, orderId } = await setupShopWithOrder();

  // 1. Direct service-level simultaneous Promise.all (true microtask interleaving) for full 2000.00 balance
  const paySettled = await Promise.allSettled(
    Array.from({ length: 5 }, (_, idx) =>
      addOrderPayment(shop.id, userId, orderId, {
        paymentMethod: 'BKASH',
        transactionId: `TRX-RACE-${idx}`,
        amount: '2000.00',
      })
    )
  );

  const created = paySettled.filter((r) => r.status === 'fulfilled');
  const rejected = paySettled.filter((r) => r.status === 'rejected');
  assert.equal(created.length, 1, 'Exactly one simultaneous full-balance payment must succeed');
  assert.equal(rejected.length, 4, 'All duplicate simultaneous payments must be rejected');
  for (const r of rejected) {
    assert.ok(r.reason.statusCode === 409 || r.reason.statusCode === 400);
  }

  // 2. Subsequent HTTP payment attempt must be rejected with 400 overpayment
  const extraHttp = await request(app)
    .post(`/api/orders/${orderId}/payments`)
    .set('Authorization', `Bearer ${token}`)
    .send({ paymentMethod: 'CASH', amount: '1.00' });
  assert.equal(extraHttp.status, 400);

  const orderRes = await request(app)
    .get(`/api/orders/${orderId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(orderRes.status, 200);
  assert.equal(orderRes.body.data.advanceAmount, '2000.00');
  assert.equal(orderRes.body.data.dueAmount, '0.00');
  assert.equal(orderRes.body.data.paymentStatus, 'PAID');
  assert.equal(orderRes.body.data.payments.length, 1, 'Only 1 payment row must exist in ledger');
});
