import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-picof-commerce-key-12345';

import { setPrismaClient } from '../src/config/prisma.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';
import { createApp } from '../src/app.js';

const mockPrisma = createInMemoryPrisma();
setPrismaClient(mockPrisma);
const app = createApp();

let tokenA = '';
let shopAId = '';
let productAId = '';
let customerAId = '';
let orderAId = '';

let tokenB = '';
let shopBId = '';

test('1. Register User A with Shop A & Login', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Rahim Uddin',
    email: 'rahim@dhakashop.com',
    password: 'password123',
    phone: '01711000001',
    shopName: 'Dhaka Fashion House',
    facebookPageName: '@dhakafashionhouse',
  });

  assert.equal(reg.status, 201);
  assert.equal(reg.body.success, true);
  assert.ok(reg.body.data.token);
  assert.equal(reg.body.data.activeShop.shopName, 'Dhaka Fashion House');
  tokenA = reg.body.data.token;
  shopAId = reg.body.data.activeShop.id;

  const login = await request(app).post('/api/auth/login').send({
    email: 'rahim@dhakashop.com',
    password: 'password123',
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.data.token);
});

test('2. Add Product & Customer in Shop A', async () => {
  const prod = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      productName: 'Jamdani Sharee',
      sku: 'JAM-001',
      price: '2500.00',
      purchasePrice: '1800.00',
      stockQuantity: 10,
    });

  assert.equal(prod.status, 201);
  assert.equal(prod.body.data.stockQuantity, 10);
  productAId = prod.body.data.id;

  const cust = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      name: 'Nusrat Jahan',
      phone: '01812345678',
      address: 'House 12, Road 4, Dhanmondi',
      district: 'Dhaka',
      area: 'Dhanmondi',
    });

  assert.equal(cust.status, 201);
  customerAId = cust.body.data.id;
});

test('3. Create Order with Multiple Items (Catalog + Custom), Discount, Delivery & Advance', async () => {
  const res = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      customerId: customerAId,
      items: [
        { productId: productAId, quantity: 2, unitPrice: '2500.00' },
        { productName: 'Custom Gift Wrap', quantity: 1, unitPrice: '150.00' },
      ],
      discount: '250.00',
      deliveryCharge: '100.00',
      advanceAmount: '1000.00',
      advancePaymentMethod: 'BKASH',
      advanceTransactionId: 'TRX998877',
      orderStatus: 'PENDING',
    });

  assert.equal(res.status, 201);
  const order = res.body.data;
  orderAId = order.id;

  // Subtotal = 2*2500 + 150 = 5150.00
  // Total = 5150 - 250 + 100 = 5000.00
  // Due = 5000 - 1000 = 4000.00
  assert.equal(order.subtotal, '5150.00');
  assert.equal(order.totalAmount, '5000.00');
  assert.equal(order.advanceAmount, '1000.00');
  assert.equal(order.dueAmount, '4000.00');
  assert.equal(order.paymentStatus, 'PARTIAL');
  assert.equal(order.stockDeducted, false); // Default rule: ON_CONFIRM
  assert.match(order.orderNumber, /^ORD-\d{6}-00001$/);
  assert.match(order.invoiceNumber, /^INV-\d{6}-00001$/);

  // Stock should still be 10 since order is PENDING
  const prodCheck = await request(app)
    .get(`/api/products/${productAId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prodCheck.body.data.stockQuantity, 10);
});

test('4. Record Additional Payment & Block Overpayment', async () => {
  // Overpayment attempt (4500 > 4000 due) must fail
  const over = await request(app)
    .post(`/api/orders/${orderAId}/payments`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      paymentMethod: 'NAGAD',
      amount: '4500.00',
    });
  assert.equal(over.status, 400);

  // Valid remaining payment (4000)
  const valid = await request(app)
    .post(`/api/orders/${orderAId}/payments`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      paymentMethod: 'NAGAD',
      transactionId: 'NGD112233',
      amount: '4000.00',
    });
  assert.equal(valid.status, 201);
  assert.equal(valid.body.data.order.dueAmount, '0.00');
  assert.equal(valid.body.data.order.paymentStatus, 'PAID');
});

test('5. Confirm Order Deducts Stock Once; Shipped Does Not Deduct Again; Cancel Restores Stock', async () => {
  // Confirm -> deducts 2 units (10 -> 8)
  const confirm = await request(app)
    .patch(`/api/orders/${orderAId}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'CONFIRMED', courierName: 'Steadfast Courier', trackingId: 'SF-1001' });
  assert.equal(confirm.status, 200);
  assert.equal(confirm.body.data.stockDeducted, true);

  let prod = await request(app)
    .get(`/api/products/${productAId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 8);

  // Move to SHIPPED -> must NOT deduct again
  const shipped = await request(app)
    .patch(`/api/orders/${orderAId}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'SHIPPED' });
  assert.equal(shipped.status, 200);

  prod = await request(app)
    .get(`/api/products/${productAId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 8);

  // Cancel -> restores 2 units (8 -> 10)
  const cancelled = await request(app)
    .patch(`/api/orders/${orderAId}/status`)
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ orderStatus: 'CANCELLED' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.stockDeducted, false);

  prod = await request(app)
    .get(`/api/products/${productAId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(prod.body.data.stockQuantity, 10);
});

test('6. Invoice Generation Preserves Product Snapshot', async () => {
  const inv = await request(app)
    .get(`/api/orders/${orderAId}/invoice`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(inv.status, 200);
  assert.equal(inv.body.data.shop.shopName, 'Dhaka Fashion House');
  assert.equal(inv.body.data.order.items.length, 2);
  assert.equal(inv.body.data.order.paidAmount, '5000.00');
});

test('7. CRITICAL SECURITY: Strict Multi-Tenant Isolation Between User A and User B', async () => {
  // Register User B with Shop B
  const regB = await request(app).post('/api/auth/register').send({
    name: 'Karim Store',
    email: 'karim@gadgets.com',
    password: 'password123',
    shopName: 'Karim Gadgets BD',
  });
  assert.equal(regB.status, 201);
  tokenB = regB.body.data.token;
  shopBId = regB.body.data.activeShop.id;

  // Same phone number allowed in Shop B (not globally unique)
  const custB = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({ name: 'Nusrat Copy', phone: '01812345678' });
  assert.equal(custB.status, 201);

  // User B trying to access User A's Shop directly
  const accessShopA = await request(app)
    .get(`/api/shops/${shopAId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(accessShopA.status, 404);

  // User B trying to spoof X-Shop-Id header to Shop A
  const spoofHeader = await request(app)
    .get('/api/products')
    .set('Authorization', `Bearer ${tokenB}`)
    .set('X-Shop-Id', shopAId);
  assert.equal(spoofHeader.status, 403);

  // User B trying to fetch User A's product, customer, order, or invoice by ID
  const getProdA = await request(app)
    .get(`/api/products/${productAId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(getProdA.status, 404);

  const getCustA = await request(app)
    .get(`/api/customers/${customerAId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(getCustA.status, 404);

  const getOrderA = await request(app)
    .get(`/api/orders/${orderAId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(getOrderA.status, 404);

  const getInvA = await request(app)
    .get(`/api/orders/${orderAId}/invoice`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(getInvA.status, 404);

  // User B trying to create an order referencing User A's customer or product
  const crossTenantOrder = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${tokenB}`)
    .send({
      customerId: customerAId,
      items: [{ productId: productAId, quantity: 1 }],
    });
  assert.equal(crossTenantOrder.status, 404);

  // User B trying to switch to Shop A
  const switchToA = await request(app)
    .post(`/api/shops/${shopAId}/switch`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(switchToA.status, 403);

  // Verify Shop B dashboard sees 0 orders (zero data leak from Shop A)
  const dashB = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(dashB.status, 200);
  assert.equal(dashB.body.data.counts.totalOrders, 0);
  assert.ok(shopBId);
});
