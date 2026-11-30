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
const testEmail = `essential.features.${runId}@picof.test`;

after(async () => {
  try {
    const user = await prisma.user.findUnique({ where: { email: testEmail } });
    if (user) {
      const shops = await prisma.shop.findMany({ where: { userId: user.id }, select: { id: true } });
      const shopIds = shops.map((s) => s.id);
      await prisma.user.update({ where: { id: user.id }, data: { activeShopId: null } });
      if (shopIds.length) {
        await prisma.orderStatusHistory.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.inventoryMovement.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.payment.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.orderItem.deleteMany({ where: { order: { shopId: { in: shopIds } } } });
        await prisma.order.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.productVariant.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.product.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.customer.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shopSequence.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.subscription.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.auditLog.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shopMember.deleteMany({ where: { shopId: { in: shopIds } } });
        await prisma.shop.deleteMany({ where: { id: { in: shopIds } } });
      }
      await prisma.auditLog.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

test('Essential Business Features: Variants, Duplicates, History, Timeline, Low-Stock, Profit & CSV Import/Export', async () => {
  // Register & upgrade shop to PRO for full reports testing
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Essential Tester',
    email: testEmail,
    password: 'Password@123',
    shopName: 'Dhaka Trends Studio',
  });
  assert.equal(reg.status, 201);
  const token = reg.body.data.token;
  const shopId = BigInt(reg.body.data.activeShop.id);
  await prisma.subscription.updateMany({
    where: { shopId },
    data: { planName: 'PRO', status: 'ACTIVE' },
  });

  // 1. Product with Size/Color Variants
  const prodRes = await request(app)
    .post('/api/products')
    .set('Authorization', `Bearer ${token}`)
    .send({
      productName: 'Premium Panjabi',
      sku: `PNJ-${runId}`,
      price: '2000.00',
      purchasePrice: '1200.00',
      variants: [
        { size: 'L', color: 'Black', sku: `PNJ-L-BLK-${runId}`, price: '2200.00', purchasePrice: '1300.00', stockQuantity: 6 },
        { size: 'XL', color: 'White', sku: `PNJ-XL-WHT-${runId}`, stockQuantity: 2 },
      ],
    });
  assert.equal(prodRes.status, 201);
  const prod = prodRes.body.data;
  assert.equal(prod.variants.length, 2);
  assert.equal(prod.stockQuantity, 8); // 6 + 2
  const variantL = prod.variants.find((v) => v.size === 'L');
  const variantXL = prod.variants.find((v) => v.size === 'XL');

  // 2. Low-stock alert catches XL variant (stock 2 <= 5)
  const lowStock = await request(app)
    .get('/api/products/low-stock')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(lowStock.status, 200);
  assert.ok(lowStock.body.data.some((x) => x.variantId === variantXL.id));

  // 3. Customer duplicate detection (normalized BD phone)
  const cust1 = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Arif Hossain', phone: '01711-223344', district: 'Dhaka' });
  assert.equal(cust1.status, 201);
  const custId = cust1.body.data.id;

  const dupCheck = await request(app)
    .get('/api/customers/check-duplicate?phone=%2B8801711223344')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(dupCheck.status, 200);
  assert.equal(dupCheck.body.data.isDuplicate, true);

  // Creating duplicate without allowDuplicate returns 409
  const dupCreate = await request(app)
    .post('/api/customers')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Arif Duplicate', phone: '+8801711223344' });
  assert.equal(dupCreate.status, 409);

  // 4. Create Order using Variant L (qty 2 x 2200 = 4400; cost 2 x 1300 = 2600; discount 200 -> Gross Profit = 4400 - 200 - 2600 = 1600)
  const ordRes = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({
      customerId: custId,
      items: [{ productId: prod.id, variantId: variantL.id, quantity: 2 }],
      discount: '200.00',
      deliveryCharge: '100.00',
      advanceAmount: '1000.00',
      advancePaymentMethod: 'BKASH',
      orderStatus: 'PENDING',
    });
  assert.equal(ordRes.status, 201);
  const orderId = ordRes.body.data.id;
  assert.equal(ordRes.body.data.totalCost, '2600.00');
  assert.equal(ordRes.body.data.grossProfit, '1600.00');

  // Confirm order -> Variant L stock 6 -> 4, parent product stock 8 -> 6
  const conf = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({ orderStatus: 'CONFIRMED', courierName: 'Steadfast', trackingId: 'SF-VAR-1' });
  assert.equal(conf.status, 200);

  const prodAfter = await request(app)
    .get(`/api/products/${prod.id}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(prodAfter.body.data.stockQuantity, 6);
  const updatedVarL = prodAfter.body.data.variants.find((v) => v.id === variantL.id);
  assert.equal(updatedVarL.stockQuantity, 4);

  // Record payment -> adds PAYMENT_RECORDED to timeline
  await request(app)
    .post(`/api/orders/${orderId}/payments`)
    .set('Authorization', `Bearer ${token}`)
    .send({ paymentMethod: 'CASH', amount: '500.00' });

  // 5. Verify Order Status History & Activity Timeline
  const orderDetail = await request(app)
    .get(`/api/orders/${orderId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(orderDetail.status, 200);
  const eventTypes = orderDetail.body.data.statusHistory.map((h) => h.eventType);
  assert.ok(eventTypes.includes('ORDER_CREATED'));
  assert.ok(eventTypes.includes('PAYMENT_RECORDED'));
  assert.ok(eventTypes.includes('STATUS_CHANGED'));

  // 6. Verify Dashboard & Reports Profit Calculations
  const dash = await request(app)
    .get('/api/dashboard/summary')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(dash.status, 200);
  assert.equal(dash.body.data.financials.totalCost, '2600.00');
  assert.equal(dash.body.data.financials.totalGrossProfit, '1600.00');

  const salesRep = await request(app)
    .get('/api/reports/sales')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(salesRep.status, 200);
  assert.equal(salesRep.body.data.summary.grossProfit, '1600.00');

  // 7. Bulk Order CSV Export & Import
  const expCsv = await request(app)
    .get('/api/orders/export')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(expCsv.status, 200);
  assert.match(expCsv.headers['content-type'], /text\/csv/);
  assert.ok(expCsv.text.includes('Premium Panjabi'));
  assert.ok(expCsv.text.includes('1600.00'));

  const csvPayload = [
    'customer_name,customer_phone,address,district,product_name,sku,quantity,unit_price,delivery_charge,advance_amount,payment_method',
    `Arif Hossain,01711223344,Dhanmondi,Dhaka,Premium Panjabi,PNJ-L-BLK-${runId},1,,100,500,BKASH`,
    'New Buyer,01899887766,Uttara,Dhaka,Custom Scarf,,2,400,60,0,COD',
  ].join('\r\n');

  const imp = await request(app)
    .post('/api/orders/import')
    .set('Authorization', `Bearer ${token}`)
    .send({ csvText: csvPayload });
  assert.equal(imp.status, 201);
  assert.equal(imp.body.data.importedCount, 2);
  assert.equal(imp.body.data.failedCount, 0);

  // 8. Verify Customer Purchase History (Arif now has 2 orders -> repeat buyer + purchasedItems)
  const custDetail = await request(app)
    .get(`/api/customers/${custId}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(custDetail.status, 200);
  assert.equal(custDetail.body.data.summary.isRepeatBuyer, true);
  assert.equal(custDetail.body.data.summary.totalOrders, 2);
  assert.ok(custDetail.body.data.purchasedItems.length >= 1);
});
