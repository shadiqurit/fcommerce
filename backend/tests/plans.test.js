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
const planUserEmail = `plans.tester.${runId}@picof.test`;

after(async () => {
  try {
    const user = await prisma.user.findUnique({ where: { email: planUserEmail } });
    if (user) {
      const shops = await prisma.shop.findMany({ where: { userId: user.id }, select: { id: true } });
      const shopIds = shops.map((s) => s.id);
      await prisma.user.update({ where: { id: user.id }, data: { activeShopId: null } });
      if (shopIds.length) {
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

test('SaaS Plan Tiers: FREE (1), STARTER (1 + reports), PRO (10), ENTERPRISE (Unlimited)', async () => {
  // Verify public plan catalog endpoint
  const catalog = await request(app).get('/api/plans');
  assert.equal(catalog.status, 200);
  assert.equal(catalog.body.data.length, 4);

  // Register user -> gets 1 shop on FREE plan
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Plan Tester',
    email: planUserEmail,
    password: 'Password@123',
    shopName: 'Shop 1',
  });
  assert.equal(reg.status, 201);
  const token = reg.body.data.token;
  const shop1Id = BigInt(reg.body.data.activeShop.id);
  assert.equal(reg.body.data.accountPlan.code, 'FREE');
  assert.equal(reg.body.data.accountPlan.maxShops, 1);
  assert.equal(reg.body.data.accountPlan.canCreateShop, false);

  // 1. FREE plan: 2nd shop blocked (403) & Reports blocked (403)
  const freeSecondShop = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ shopName: 'Blocked Free Shop 2' });
  assert.equal(freeSecondShop.status, 403);

  const freeReports = await request(app)
    .get('/api/reports/sales')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(freeReports.status, 403);

  // 2. STARTER plan: 1 shop limit still blocks 2nd shop (403), but Reports unlocked (200)
  await prisma.subscription.updateMany({
    where: { shopId: shop1Id },
    data: { planName: 'STARTER', status: 'ACTIVE' },
  });

  const starterSecondShop = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ shopName: 'Blocked Starter Shop 2' });
  assert.equal(starterSecondShop.status, 403);

  const starterReports = await request(app)
    .get('/api/reports/sales')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(starterReports.status, 200);

  // 3. PRO plan: allows up to 10 shops; 11th shop blocked (403)
  await prisma.subscription.updateMany({
    where: { shopId: shop1Id },
    data: { planName: 'PRO', status: 'ACTIVE' },
  });

  for (let i = 2; i <= 10; i += 1) {
    const res = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${token}`)
      .send({ shopName: `Pro Shop ${i}` });
    assert.equal(res.status, 201, `Failed creating PRO shop #${i}`);
  }

  const pro11th = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ shopName: 'Blocked Pro Shop 11' });
  assert.equal(pro11th.status, 403);

  // 4. ENTERPRISE plan: unlimited shops (11th and 12th succeed)
  await prisma.subscription.updateMany({
    where: { shopId: shop1Id },
    data: { planName: 'ENTERPRISE', status: 'ACTIVE' },
  });

  const ent11 = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ shopName: 'Enterprise Shop 11' });
  assert.equal(ent11.status, 201);

  const ent12 = await request(app)
    .post('/api/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ shopName: 'Enterprise Shop 12' });
  assert.equal(ent12.status, 201);

  const me = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.accountPlan.code, 'ENTERPRISE');
  assert.equal(me.body.data.accountPlan.maxShops, null);
  assert.equal(me.body.data.accountPlan.ownedShopsCount, 12);
  assert.equal(me.body.data.accountPlan.canCreateShop, true);
});
