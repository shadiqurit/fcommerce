import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import dotenv from 'dotenv';

dotenv.config();
process.env.NODE_ENV = 'test';

import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
const runId = Date.now();

const emailA = `e2e.seller.a.${runId}@picof.test`;
const emailB = `e2e.seller.b.${runId}@picof.test`;

async function apiReq(path, { method = 'GET', token = null, shopId = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (shopId) headers['X-Shop-Id'] = String(shopId);

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, body: json };
}

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { in: [emailA, emailB] } },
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
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
});

test('Full E2E Business Workflow & Cross-Tenant Security on Live HTTP + MySQL 8', async () => {
  // 1. Register User A (without shop first, then create shop explicitly)
  const regA = await apiReq('/auth/register', {
    method: 'POST',
    body: {
      name: 'Nadia Rahman',
      email: emailA,
      password: 'StrongPassword@123',
      phone: '01710000001',
    },
  });
  assert.equal(regA.status, 201);
  assert.ok(regA.body.data.token);
  const tokenA = regA.body.data.token;

  // 2. Create Shop A
  const createShopA = await apiReq('/shops', {
    method: 'POST',
    token: tokenA,
    body: {
      shopName: 'Nadia Boutique Dhaka',
      facebookPageName: '@nadiaboutiquedhaka',
      phone: '01710000001',
      address: 'House 22, Road 7, Uttara, Dhaka',
      lowStockThreshold: 5,
      stockDeductionRule: 'ON_CONFIRM',
    },
  });
  assert.equal(createShopA.status, 201);
  const shopAId = createShopA.body.data.id;

  // 3. Add 2 Products (with initial stock -> should record PURCHASE inventory movements)
  const prod1 = await apiReq('/products', {
    method: 'POST',
    token: tokenA,
    body: {
      productName: 'Muslin Jamdani Sharee',
      sku: `MJS-${runId}`,
      price: '4500.50',
      purchasePrice: '3200.00',
      stockQuantity: 12,
    },
  });
  assert.equal(prod1.status, 201);
  const prod1Id = prod1.body.data.id;

  const prod2 = await apiReq('/products', {
    method: 'POST',
    token: tokenA,
    body: {
      productName: 'Embroidered Orna',
      sku: `EON-${runId}`,
      price: '850.25',
      purchasePrice: '550.00',
      stockQuantity: 20,
    },
  });
  assert.equal(prod2.status, 201);
  const prod2Id = prod2.body.data.id;

  // 4. Create Customer
  const custA = await apiReq('/customers', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Tasnim Sultana',
      phone: '01912345678',
      alternativePhone: '01812345678',
      address: 'Flat 4B, Dhanmondi 27',
      district: 'Dhaka',
      area: 'Dhanmondi',
    },
  });
  assert.equal(custA.status, 201);
  const custAId = custA.body.data.id;

  // 5. Create Order with 2 catalog products + 1 custom item, discount, delivery charge & advance payment
  // Line 1: 2 x 4500.50 = 9001.00
  // Line 2: 3 x 850.25  = 2550.75
  // Line 3: 1 x 148.25  =  148.25 (custom gift box)
  // Subtotal            = 11700.00
  // Discount            =   200.00
  // Delivery Charge     =   120.00
  // Total Amount        = 11620.00
  // Advance Payment     =  2000.00 (bKash)
  // Due Amount          =  9620.00
  const orderRes = await apiReq('/orders', {
    method: 'POST',
    token: tokenA,
    body: {
      customerId: custAId,
      items: [
        { productId: prod1Id, quantity: 2 },
        { productId: prod2Id, quantity: 3 },
        { productName: 'Premium Gift Box', quantity: 1, unitPrice: '148.25' },
      ],
      discount: '200.00',
      deliveryCharge: '120.00',
      advanceAmount: '2000.00',
      advancePaymentMethod: 'BKASH',
      advanceTransactionId: 'BKASH-ADV-001',
      orderStatus: 'PENDING',
      note: 'Call before delivery',
    },
  });
  assert.equal(orderRes.status, 201);
  const order = orderRes.body.data;
  assert.equal(order.subtotal, '11700.00');
  assert.equal(order.discount, '200.00');
  assert.equal(order.deliveryCharge, '120.00');
  assert.equal(order.totalAmount, '11620.00');
  assert.equal(order.advanceAmount, '2000.00');
  assert.equal(order.dueAmount, '9620.00');
  assert.equal(order.paymentStatus, 'PARTIAL');
  assert.equal(order.stockDeducted, false);

  // Verify stock NOT deducted yet while PENDING
  assert.equal((await apiReq(`/products/${prod1Id}`, { token: tokenA })).body.data.stockQuantity, 12);
  assert.equal((await apiReq(`/products/${prod2Id}`, { token: tokenA })).body.data.stockQuantity, 20);

  // 6. Record Partial Payment (3620.00 via Nagad -> Paid = 5620.00, Due = 6000.00, Status = PARTIAL)
  const partialPay = await apiReq(`/orders/${order.id}/payments`, {
    method: 'POST',
    token: tokenA,
    body: {
      paymentMethod: 'NAGAD',
      transactionId: 'NAGAD-PART-002',
      amount: '3620.00',
      note: 'Second installment',
    },
  });
  assert.equal(partialPay.status, 201);
  assert.equal(partialPay.body.data.order.advanceAmount, '5620.00');
  assert.equal(partialPay.body.data.order.dueAmount, '6000.00');
  assert.equal(partialPay.body.data.order.paymentStatus, 'PARTIAL');

  // Verify Overpayment Guard (6000.01 > 6000.00 due -> 400)
  const overPay = await apiReq(`/orders/${order.id}/payments`, {
    method: 'POST',
    token: tokenA,
    body: { paymentMethod: 'CASH', amount: '6000.01' },
  });
  assert.equal(overPay.status, 400);

  // 7. Update Order Status: PENDING -> CONFIRMED -> SHIPPED -> DELIVERED
  const confirmed = await apiReq(`/orders/${order.id}/status`, {
    method: 'PATCH',
    token: tokenA,
    body: {
      orderStatus: 'CONFIRMED',
      courierName: 'Steadfast Courier',
      trackingId: 'SF-E2E-9001',
      deliveryStatus: 'Booked',
    },
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.stockDeducted, true);

  // Stock deducted ONCE: prod1 (12 -> 10), prod2 (20 -> 17)
  assert.equal((await apiReq(`/products/${prod1Id}`, { token: tokenA })).body.data.stockQuantity, 10);
  assert.equal((await apiReq(`/products/${prod2Id}`, { token: tokenA })).body.data.stockQuantity, 17);

  // Move to SHIPPED then DELIVERED -> stock MUST remain 10 and 17 (no double deduction)
  await apiReq(`/orders/${order.id}/status`, {
    method: 'PATCH',
    token: tokenA,
    body: { orderStatus: 'SHIPPED', deliveryStatus: 'In Transit' },
  });
  await apiReq(`/orders/${order.id}/status`, {
    method: 'PATCH',
    token: tokenA,
    body: { orderStatus: 'DELIVERED', deliveryStatus: 'Delivered' },
  });
  assert.equal((await apiReq(`/products/${prod1Id}`, { token: tokenA })).body.data.stockQuantity, 10);
  assert.equal((await apiReq(`/products/${prod2Id}`, { token: tokenA })).body.data.stockQuantity, 17);

  // Verify Inventory Movements recorded (2 initial PURCHASE + 2 SALE = 4)
  const movements = await apiReq('/inventory/movements', { token: tokenA });
  assert.equal(movements.status, 200);
  assert.equal(movements.body.data.length, 4);
  const saleMovs = movements.body.data.filter((m) => m.movementType === 'SALE');
  assert.equal(saleMovs.length, 2);

  // 8. Change product price & archive product -> verify historical Invoice snapshot is preserved!
  await apiReq(`/products/${prod1Id}`, {
    method: 'PUT',
    token: tokenA,
    body: { price: '5999.00' },
  });

  const invoice = await apiReq(`/orders/${order.id}/invoice`, { token: tokenA });
  assert.equal(invoice.status, 200);
  assert.equal(invoice.body.data.shop.shopName, 'Nadia Boutique Dhaka');
  assert.equal(invoice.body.data.order.invoiceNumber, order.invoiceNumber);
  assert.equal(invoice.body.data.order.totalAmount, '11620.00');
  assert.equal(invoice.body.data.order.paidAmount, '5620.00');
  assert.equal(invoice.body.data.order.dueAmount, '6000.00');
  const invItem1 = invoice.body.data.order.items.find((i) => i.productId === prod1Id);
  assert.equal(invItem1.unitPrice, '4500.50'); // Historical snapshot preserved!

  // 9. Verify Dashboard accurately separates Order Value vs Collected Payments vs Outstanding Due
  const dashA = await apiReq('/dashboard/summary', { token: tokenA });
  assert.equal(dashA.status, 200);
  assert.equal(dashA.body.data.financials.totalOrderValue, '11620.00');
  assert.equal(dashA.body.data.financials.totalCollectedPayments, '5620.00');
  assert.equal(dashA.body.data.financials.totalOutstandingDue, '6000.00');

  // 10. CROSS-TENANT SECURITY TEST (Register User B with Shop B and attempt unauthorized access)
  const regB = await apiReq('/auth/register', {
    method: 'POST',
    body: {
      name: 'Malicious Tenant B',
      email: emailB,
      password: 'StrongPassword@123',
      shopName: 'Tenant B Store',
    },
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.body.data.token;

  // Every cross-tenant attempt MUST be rejected
  assert.equal((await apiReq(`/shops/${shopAId}`, { token: tokenB })).status, 404);
  assert.equal((await apiReq(`/shops/${shopAId}/switch`, { method: 'POST', token: tokenB })).status, 403);
  assert.equal((await apiReq('/orders', { token: tokenB, shopId: shopAId })).status, 403);
  assert.equal((await apiReq(`/orders/${order.id}`, { token: tokenB })).status, 404);
  assert.equal((await apiReq(`/orders/${order.id}/invoice`, { token: tokenB })).status, 404);
  assert.equal(
    (
      await apiReq(`/orders/${order.id}/payments`, {
        method: 'POST',
        token: tokenB,
        body: { paymentMethod: 'CASH', amount: '100.00' },
      })
    ).status,
    404
  );
  assert.equal((await apiReq(`/products/${prod1Id}`, { token: tokenB })).status, 404);
  assert.equal((await apiReq(`/customers/${custAId}`, { token: tokenB })).status, 404);
  assert.equal(
    (
      await apiReq('/orders', {
        method: 'POST',
        token: tokenB,
        body: { customerId: custAId, items: [{ productId: prod1Id, quantity: 1 }] },
      })
    ).status,
    404
  );

  // Tenant B sees zero records from Tenant A
  const dashB = await apiReq('/dashboard/summary', { token: tokenB });
  assert.equal(dashB.status, 200);
  assert.equal(dashB.body.data.counts.totalOrders, 0);
  assert.equal(dashB.body.data.financials.totalOrderValue, '0.00');
});
