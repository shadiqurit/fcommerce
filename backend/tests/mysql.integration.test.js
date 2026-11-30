import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import request from 'supertest';

dotenv.config();
process.env.NODE_ENV = 'test';

import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

const app = createApp();
const runId = Date.now();

const createdUserEmails = [
  `tenant.a.${runId}@picof.test`,
  `tenant.b.${runId}@picof.test`,
];

let tokenA = '';
let shopA1Id = '';
let shopA2Id = '';
let productA1Id = '';
let productA2Id = '';
let customerAId = '';
let orderA1Id = '';
let orderA2Id = '';
let expenseAId = '';

let tokenB = '';
let shopBId = '';

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { in: createdUserEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      const shops = await prisma.shop.findMany({
        where: { userId: { in: userIds } },
        select: { id: true },
      });
      const shopIds = shops.map((s) => s.id);

      await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { activeShopId: null },
      });

      if (shopIds.length > 0) {
        await prisma.inventoryMovement.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.payment.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.orderItem.deleteMany({ where: { order: { shopId: { in: shopIds } } } });
        await prisma.order.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.product.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.customer.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.expense.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shopSequence.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.subscription.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.auditLog.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shopMember.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shop.deleteMany({ where: { id: { in: shopIds } } });
      }
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

test('MySQL Live: Health & Couriers endpoints', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.data.status, 'healthy');

  const couriers = await request(app).get('/api/couriers');
  assert.equal(couriers.status, 200);
  assert.ok(Array.isArray(couriers.body.data));
  assert.ok(couriers.body.data.some((c) => c.code === 'STEADFAST'));
});

test('MySQL Live: Auth register, login, me, update profile', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Sadia Islam',
    email: createdUserEmails[0],
    password: 'Password@123',
    phone: '01711111111',
    shopName: 'Sadia Couture BD',
    facebookPageName: '@sadiacouturebd',
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.data.token);
  assert.equal(reg.body.data.user.passwordHash, undefined);
  tokenA = reg.body.data.token;
  shopA1Id = reg.body.data.activeShop.id;

  const login = await request(app).post('/api/auth/login').send({
    email: createdUserEmails[0],
    password: 'Password@123',
  });
  assert.equal(login.status, 200);
  tokenA = login.body.data.token;

  const me = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, createdUserEmails[0]);

  const updateMe = await request(app)
    .put('/api/auth/me')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ name: 'Sadia Islam Updated', phone: '01722222222' });
  assert.equal(updateMe.status, 200);
  assert.equal(updateMe.body.data.user.name, 'Sadia Islam Updated');
});

test('MySQL Live: Shops create, list, update, and switch', async () => {
  // Upgrade Shop A1 to PRO so User A can create additional shops and access reports
  await prisma.subscription.updateMany({
    where: { shopId: BigInt(shopA1Id) },
    data: { planName: 'PRO', status: 'ACTIVE' },
  });

  const create2 = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      shopName: 'Sadia Cosmetics',
      phone: '01733333333',
      lowStockThreshold: 3,
      stockDeductionRule: 'ON_CONFIRM',
    });
  assert.equal(create2.status, 201);
  shopA2Id = create2.body.data.id;

  const list = await request(app)
    .get('/api/shops')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 2);

  // Switch back to Shop A1
  const sw = await request(app)
    .post(`/api/shops/${shopA1Id}/switch`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(sw.status, 200);
  assert.equal(sw.body.data.id, shopA1Id);

  const upd = await request(app)
    .put(`/api/shops/${shopA1Id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ address: 'House 10, Banani, Dhaka', lowStockThreshold: 5 });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.address, 'House 10, Banani, Dhaka');
});

test('MySQL Live: Products CRUD, low-stock, and archive', async () => {
  const p1 = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      productName: 'Katan Sharee',
      sku: `KAT-${runId}`,
      price: '3200.50',
      purchasePrice: '2400.00',
      stockQuantity: 10,
    });
  assert.equal(p1.status, 201);
  productA1Id = p1.body.data.id;

  const p2 = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      productName: 'Silk Dupatta',
      sku: `SLK-${runId}`,
      price: '650.00',
      stockQuantity: 3,
    });
  assert.equal(p2.status, 201);
  productA2Id = p2.body.data.id;

  const lowStock = await request(app)
    .get('/api/products/low-stock')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(lowStock.status, 200);
  assert.equal(lowStock.body.data.length, 1);
  assert.equal(lowStock.body.data[0].id, productA2Id);

  const upd = await request(app)
    .put(`/api/products/${productA2Id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ stockQuantity: 4 });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.stockQuantity, 4);

  const arch = await request(app)
    .delete(`/api/products/${productA2Id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(arch.status, 200);
  assert.equal(arch.body.data.isActive, false);
});

test('MySQL Live: Customers CRUD and search by phone', async () => {
  const c1 = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      name: 'Farhana Akter',
      phone: '01855555555',
      address: 'Mirpur 10, Dhaka',
      district: 'Dhaka',
      area: 'Mirpur',
    });
  assert.equal(c1.status, 201);
  customerAId = c1.body.data.id;

  const search = await request(app)
    .get('/api/customers?search=0185555')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(search.status, 200);
  assert.equal(search.body.data.length, 1);
  assert.equal(search.body.data[0].id, customerAId);
});

test('MySQL Live: Orders, decimal math, payments, stock deduction/restoration, and invoice', async () => {
  const ord1 = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      customerId: customerAId,
      items: [
        { productId: productA1Id, quantity: 2, unitPrice: '3200.50' },
        { productName: 'Custom Gift Box', quantity: 1, unitPrice: '199.00' },
      ],
      discount: '100.00',
      deliveryCharge: '120.00',
      advanceAmount: '1500.00',
      advancePaymentMethod: 'BKASH',
      advanceTransactionId: 'BKS9001',
      orderStatus: 'PENDING',
    });
  assert.equal(ord1.status, 201);
  orderA1Id = ord1.body.data.id;
  // 2*3200.50 + 199.00 = 6600.00; Total = 6600 - 100 + 120 = 6620.00; Due = 5120.00
  assert.equal(ord1.body.data.subtotal, '6600.00');
  assert.equal(ord1.body.data.totalAmount, '6620.00');
  assert.equal(ord1.body.data.dueAmount, '5120.00');
  assert.equal(ord1.body.data.paymentStatus, 'PARTIAL');
  assert.equal(ord1.body.data.stockDeducted, false);

  // Confirm order -> deducts 2 from 10 => 8
  const conf = await request(app)
    .patch(`/api/orders/${orderA1Id}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'CONFIRMED', courierName: 'Steadfast', trackingId: 'SF-7788' });
  assert.equal(conf.status, 200);
  assert.equal(conf.body.data.stockDeducted, true);

  let prod = await request(app)
    .get(`/api/products/${productA1Id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 8);

  // Move to DELIVERED -> must NOT double-deduct
  const deliv = await request(app)
    .patch(`/api/orders/${orderA1Id}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'DELIVERED' });
  assert.equal(deliv.status, 200);
  prod = await request(app)
    .get(`/api/products/${productA1Id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 8);

  // Overpayment must be rejected
  const overpay = await request(app)
    .post(`/api/orders/${orderA1Id}/payments`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ paymentMethod: 'CASH', amount: '6000.00' });
  assert.equal(overpay.status, 400);

  // Valid payment settles remaining due
  const pay = await request(app)
    .post(`/api/orders/${orderA1Id}/payments`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ paymentMethod: 'NAGAD', transactionId: 'NGD5544', amount: '5120.00' });
  assert.equal(pay.status, 201);
  assert.equal(pay.body.data.order.dueAmount, '0.00');
  assert.equal(pay.body.data.order.paymentStatus, 'PAID');

  // Create second order, confirm, then cancel -> restores stock (8 -> 7 -> 8)
  const ord2 = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      customerId: customerAId,
      items: [{ productId: productA1Id, quantity: 1 }],
      orderStatus: 'CONFIRMED',
    });
  assert.equal(ord2.status, 201);
  orderA2Id = ord2.body.data.id;
  assert.notEqual(ord2.body.data.orderNumber, ord1.body.data.orderNumber);

  prod = await request(app)
    .get(`/api/products/${productA1Id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 7);

  const cancel = await request(app)
    .patch(`/api/orders/${orderA2Id}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'CANCELLED' });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.data.stockDeducted, false);

  prod = await request(app)
    .get(`/api/products/${productA1Id}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 8);

  // Invoice endpoint
  const inv = await request(app)
    .get(`/api/orders/${orderA1Id}/invoice`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(inv.status, 200);
  assert.equal(inv.body.data.order.paidAmount, '6620.00');
  assert.equal(inv.body.data.order.items.length, 2);
});

test('MySQL Live: Inventory adjustments, Expenses, Dashboard & Reports', async () => {
  const adj = await request(app)
    .post('/api/inventory/adjustments')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ productId: productA1Id, movementType: 'RESTOCK', quantity: 5, note: 'New batch' });
  assert.equal(adj.status, 201);

  const mov = await request(app)
    .get('/api/inventory/movements')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(mov.status, 200);
  assert.ok(mov.body.data.length >= 4);

  const exp = await request(app)
    .post('/api/expenses')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ expenseTitle: 'FB Boost', category: 'Marketing', amount: '500.00' });
  assert.equal(exp.status, 201);
  expenseAId = exp.body.data.id;

  const dash = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(dash.status, 200);
  assert.equal(dash.body.data.counts.totalOrders, 2);
  assert.equal(dash.body.data.counts.deliveredOrders, 1);
  assert.equal(dash.body.data.counts.cancelledOrders, 1);
  assert.equal(dash.body.data.financials.totalOrderValue, '6620.00');
  assert.equal(dash.body.data.financials.totalCollectedPayments, '6620.00');
  assert.equal(dash.body.data.financials.totalOutstandingDue, '0.00');

  const chart = await request(app)
    .get('/api/dashboard/sales-chart?days=7')
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(chart.status, 200);
  assert.equal(chart.body.data.length, 7);

  for (const ep of ['sales', 'orders', 'payments', 'products', 'customers', 'expenses']) {
    const r = await request(app)
      .get(`/api/reports/${ep}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(r.status, 200, `Report /reports/${ep} failed`);
  }
});

test('MySQL Live: CRITICAL Multi-Tenant Isolation (User B vs User A)', async () => {
  const regB = await request(app).post('/api/auth/register').send({
    name: 'Tanvir Ahmed',
    email: createdUserEmails[1],
    password: 'Password@123',
    shopName: 'Tanvir Tech BD',
  });
  assert.equal(regB.status, 201);
  tokenB = regB.body.data.token;
  shopBId = regB.body.data.activeShop.id;
  assert.notEqual(shopBId, shopA1Id);

  // Cross-tenant probes MUST all be denied (403 / 404)
  assert.equal((await request(app).get(`/api/shops/${shopA1Id}`).set('Authorization', `Bearer ${tokenB}`)).status, 404);
  assert.equal((await request(app).post(`/api/shops/${shopA1Id}/switch`).set('Authorization', `Bearer ${tokenB}`)).status, 403);
  assert.equal((await request(app).get('/api/products').set('Authorization', `Bearer ${tokenB}`).set('X-Shop-Id', shopA1Id)).status, 403);
  assert.equal((await request(app).get(`/api/products/${productA1Id}`).set('Authorization', `Bearer ${tokenB}`)).status, 404);
  assert.equal((await request(app).get(`/api/customers/${customerAId}`).set('Authorization', `Bearer ${tokenB}`)).status, 404);
  assert.equal((await request(app).get(`/api/orders/${orderA1Id}`).set('Authorization', `Bearer ${tokenB}`)).status, 404);
  assert.equal((await request(app).get(`/api/orders/${orderA1Id}/invoice`).set('Authorization', `Bearer ${tokenB}`)).status, 404);
  assert.equal((await request(app).put(`/api/expenses/${expenseAId}`).set('Authorization', `Bearer ${tokenB}`).send({ amount: '1.00' })).status, 404);

  // User B trying to create order using User A's customer & product
  const badOrder = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({
      customerId: customerAId,
      items: [{ productId: productA1Id, quantity: 1 }],
    });
  assert.equal(badOrder.status, 404);

  // User B dashboard must show 0 orders and 0.00 revenue
  const dashB = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(dashB.status, 200);
  assert.equal(dashB.body.data.counts.totalOrders, 0);
  assert.equal(dashB.body.data.financials.totalOrderValue, '0.00');
});
