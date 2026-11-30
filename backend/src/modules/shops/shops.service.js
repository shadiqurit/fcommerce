import { prisma } from '../../config/prisma.js';
import { getHighestPlanFromSubscriptions, getPlanConfig } from '../../config/plans.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function listUserShops(userId) {
  const memberships = await prisma.shopMember.findMany({
    where: { userId },
    include: { shop: true },
    orderBy: { createdAt: 'asc' },
  });

  const shopIds = memberships.map((m) => m.shop.id);
  const subs = shopIds.length
    ? await prisma.subscription.findMany({
        where: { shopId: { in: shopIds } },
        orderBy: { id: 'desc' },
      })
    : [];
  const subByShop = new Map();
  for (const s of subs) {
    const key = s.shopId.toString();
    if (!subByShop.has(key)) subByShop.set(key, s);
  }

  return memberships.map((m) => {
    const sub = subByShop.get(m.shop.id.toString()) || null;
    return {
      ...m.shop,
      role: m.role,
      subscription: sub,
      planLimits: getPlanConfig(sub?.planName || 'FREE'),
    };
  });
}

export async function createShop(userId, input) {
  // Enforce plan-based shop limit: FREE (1), STARTER (1), PRO (10), ENTERPRISE (Unlimited)
  const ownedShops = await prisma.shop.findMany({
    where: { userId },
    select: { id: true },
  });

  let assignedPlanCode = 'FREE';
  let inheritedExpiry = null;

  if (ownedShops.length > 0) {
    const existingSubs = await prisma.subscription.findMany({
      where: { shopId: { in: ownedShops.map((s) => s.id) } },
      orderBy: { id: 'desc' },
    });
    const latestPerShop = [];
    const seen = new Set();
    for (const s of existingSubs) {
      const k = s.shopId.toString();
      if (!seen.has(k)) {
        seen.add(k);
        latestPerShop.push(s);
      }
    }

    const effectivePlan = getHighestPlanFromSubscriptions(latestPerShop);
    if (effectivePlan.maxShops !== null && ownedShops.length >= effectivePlan.maxShops) {
      throw new AppError(
        `Shop limit reached: your ${effectivePlan.name} plan allows up to ${effectivePlan.maxShops} shop(s). Upgrade to PRO (10 shops) or ENTERPRISE (unlimited) to add more shops.`,
        403
      );
    }

    assignedPlanCode = effectivePlan.code;
    const matchingSub = latestPerShop.find(
      (s) => getPlanConfig(s.planName).code === effectivePlan.code
    );
    inheritedExpiry = matchingSub?.expiresAt || null;
  }

  return prisma.$transaction(async (tx) => {
    const shop = await tx.shop.create({
      data: {
        userId,
        shopName: input.shopName,
        facebookPageName: input.facebookPageName || null,
        phone: input.phone || null,
        address: input.address || null,
        logoUrl: input.logoUrl || null,
        currency: input.currency || 'BDT',
        lowStockThreshold: input.lowStockThreshold ?? 5,
        stockDeductionRule: input.stockDeductionRule || 'ON_CONFIRM',
      },
    });

    await tx.shopMember.create({
      data: {
        shopId: shop.id,
        userId,
        role: 'OWNER',
      },
    });

    const subscription = await tx.subscription.create({
      data: {
        shopId: shop.id,
        planName: assignedPlanCode,
        startsAt: new Date(),
        expiresAt: inheritedExpiry,
        status: 'ACTIVE',
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { activeShopId: shop.id },
    });

    await recordAuditLog({
      tx,
      shopId: shop.id,
      userId,
      action: 'SHOP_CREATED',
      entityType: 'Shop',
      entityId: shop.id,
    });

    return {
      ...shop,
      role: 'OWNER',
      subscription,
      planLimits: getPlanConfig(assignedPlanCode),
    };
  });
}

export async function getShopForUser(userId, shopIdRaw) {
  const shopId = parseBigIntId(shopIdRaw, 'shop ID');
  const membership = await prisma.shopMember.findUnique({
    where: {
      shopId_userId: { shopId, userId },
    },
    include: { shop: true },
  });

  if (!membership) {
    throw new AppError('Shop not found or access denied', 404);
  }

  return { ...membership.shop, role: membership.role };
}

export async function updateShopForUser(userId, shopIdRaw, input) {
  const shopId = parseBigIntId(shopIdRaw, 'shop ID');
  const membership = await prisma.shopMember.findUnique({
    where: {
      shopId_userId: { shopId, userId },
    },
  });

  if (!membership) {
    throw new AppError('Shop not found or access denied', 404);
  }
  if (!['OWNER', 'ADMIN'].includes(membership.role)) {
    throw new AppError('Only shop owners or admins can update shop settings', 403);
  }

  const updated = await prisma.shop.update({
    where: { id: shopId },
    data: {
      ...(input.shopName !== undefined && { shopName: input.shopName }),
      ...(input.facebookPageName !== undefined && { facebookPageName: input.facebookPageName || null }),
      ...(input.phone !== undefined && { phone: input.phone || null }),
      ...(input.address !== undefined && { address: input.address || null }),
      ...(input.logoUrl !== undefined && { logoUrl: input.logoUrl || null }),
      ...(input.currency !== undefined && { currency: input.currency }),
      ...(input.lowStockThreshold !== undefined && { lowStockThreshold: input.lowStockThreshold }),
      ...(input.stockDeductionRule !== undefined && { stockDeductionRule: input.stockDeductionRule }),
    },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'SHOP_UPDATED',
    entityType: 'Shop',
    entityId: shopId,
  });

  return { ...updated, role: membership.role };
}

export async function switchActiveShop(userId, shopIdRaw) {
  const shopId = parseBigIntId(shopIdRaw, 'shop ID');
  const membership = await prisma.shopMember.findUnique({
    where: {
      shopId_userId: { shopId, userId },
    },
    include: { shop: true },
  });

  if (!membership) {
    throw new AppError('You do not have access to this shop', 403);
  }

  await prisma.user.update({
    where: { id: userId },
    data: { activeShopId: shopId },
  });

  return { ...membership.shop, role: membership.role };
}
