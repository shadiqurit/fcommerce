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
const adminEmail = `super.admin.${runId}@picof.test`;
const sellerEmail = `saas.seller.${runId}@picof.test`;

after(async () => {
  try {
    const users = await prisma.user.findMany({
      where: { email: { in: [adminEmail, sellerEmail] } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length) {
      const shops = await prisma.shop.findMany({
        where: { userId: { in: userIds } },
        select: { id: true },
      });
      const shopIds = shops.map((s) => s.id);
      await prisma.user.updateMany({ where: { id: { in: userIds } }, data: { activeShopId: null } });
      if (shopIds.length) {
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

test('Super Admin Panel & SaaS Subscription Enforcement (Live MySQL 8)', async () => {
  // Register Admin user & Seller user
  const regAdmin = await request(app).post('/api/auth/register').send({
    name: 'Platform Owner',
    email: adminEmail,
    password: 'Password@123',
    shopName: 'HQ Shop',
  });
  assert.equal(regAdmin.status, 201);
  const adminToken = regAdmin.body.data.token;
  const adminUserId = BigInt(regAdmin.body.data.user.id);

  const regSeller = await request(app).post('/api/auth/register').send({
    name: 'Seller User',
    email: sellerEmail,
    password: 'Password@123',
    shopName: 'Seller Boutique',
  });
  assert.equal(regSeller.status, 201);
  const sellerToken = regSeller.body.data.token;
  const sellerShopId = regSeller.body.data.activeShop.id;

  // Before promotion, neither user can access /api/admin/*
  const denied = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(denied.status, 403);

  // Promote admin user to Super Admin
  await prisma.user.update({
    where: { id: adminUserId },
    data: { isSuperAdmin: true },
  });

  // Seller still gets 403
  assert.equal(
    (await request(app).get('/api/admin/overview').set('Authorization', `Bearer ${sellerToken}`)).status,
    403
  );

  // Super Admin can fetch overview, users, and shops
  const ov = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(ov.status, 200);
  assert.ok(ov.body.data.totalUsers >= 2);
  assert.ok(ov.body.data.totalShops >= 2);

  const shopsRes = await request(app)
    .get(`/api/admin/shops?search=${encodeURIComponent('Seller Boutique')}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(shopsRes.status, 200);
  assert.equal(shopsRes.body.data.length, 1);

  // Super Admin expires Seller Boutique -> Seller must get 402 on tenant endpoints
  const expire = await request(app)
    .put(`/api/admin/shops/${sellerShopId}/subscription`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ planName: 'FREE_MVP', status: 'EXPIRED' });
  assert.equal(expire.status, 200);

  const blockedProducts = await request(app)
    .get('/api/products')
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(blockedProducts.status, 402);

  // Super Admin activates Seller Boutique on PRO for 365 days -> Seller regains 200 access
  const activate = await request(app)
    .put(`/api/admin/shops/${sellerShopId}/subscription`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ planName: 'PRO', status: 'ACTIVE', durationDays: 365 });
  assert.equal(activate.status, 200);
  assert.equal(activate.body.data.planName, 'PRO');
  assert.equal(activate.body.data.status, 'ACTIVE');

  const allowedProducts = await request(app)
    .get('/api/products')
    .set('Authorization', `Bearer ${sellerToken}`);
  assert.equal(allowedProducts.status, 200);
});
