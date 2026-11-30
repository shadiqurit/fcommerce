import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function getPlatformOverview() {
  const [totalUsers, totalShops, totalOrders, subs] = await Promise.all([
    prisma.user.count(),
    prisma.shop.count(),
    prisma.order.count(),
    prisma.subscription.findMany({
      orderBy: { id: 'desc' },
    }),
  ]);

  // Count latest subscription status per shop
  const latestByShop = new Map();
  for (const s of subs) {
    const key = s.shopId.toString();
    if (!latestByShop.has(key)) latestByShop.set(key, s);
  }

  let activeSubscriptions = 0;
  let trialSubscriptions = 0;
  let expiredSubscriptions = 0;
  let cancelledSubscriptions = 0;
  const now = Date.now();

  for (const s of latestByShop.values()) {
    const isDateExpired = s.expiresAt && new Date(s.expiresAt).getTime() < now;
    if (s.status === 'CANCELLED') {
      cancelledSubscriptions += 1;
    } else if (s.status === 'EXPIRED' || isDateExpired) {
      expiredSubscriptions += 1;
    } else if (s.status === 'TRIAL') {
      trialSubscriptions += 1;
    } else if (s.status === 'ACTIVE') {
      activeSubscriptions += 1;
    }
  }

  return {
    totalUsers,
    totalShops,
    totalOrders,
    subscriptions: {
      active: activeSubscriptions,
      trial: trialSubscriptions,
      expired: expiredSubscriptions,
      cancelled: cancelledSubscriptions,
    },
  };
}

export async function listAllUsers(query) {
  const { page, limit, skip } = parsePagination(query);
  const search = (query.search || '').trim();

  const where = search
    ? {
        OR: [
          { name: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
        ],
      }
    : {};

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isSuperAdmin: true,
        createdAt: true,
        _count: {
          select: { ownedShops: true, memberships: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: users,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function toggleUserSuperAdmin(actorUserId, targetUserIdRaw, isSuperAdmin) {
  const targetUserId = parseBigIntId(targetUserIdRaw, 'user ID');

  if (targetUserId === actorUserId && !isSuperAdmin) {
    throw new AppError('You cannot remove your own Super Admin access', 400);
  }

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { isSuperAdmin },
    select: {
      id: true,
      name: true,
      email: true,
      isSuperAdmin: true,
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    action: isSuperAdmin ? 'SUPER_ADMIN_GRANTED' : 'SUPER_ADMIN_REVOKED',
    entityType: 'User',
    entityId: targetUserId,
  });

  return updated;
}

export async function listAllShops(query) {
  const { page, limit, skip } = parsePagination(query);
  const search = (query.search || '').trim();

  const where = search
    ? {
        OR: [
          { shopName: { contains: search } },
          { facebookPageName: { contains: search } },
          { phone: { contains: search } },
          { owner: { email: { contains: search } } },
          { owner: { name: { contains: search } } },
        ],
      }
    : {};

  const [shops, total] = await Promise.all([
    prisma.shop.findMany({
      where,
      include: {
        owner: {
          select: { id: true, name: true, email: true, phone: true },
        },
        subscriptions: {
          orderBy: { id: 'desc' },
          take: 1,
        },
        _count: {
          select: { orders: true, products: true, customers: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.shop.count({ where }),
  ]);

  const items = shops.map((s) => {
    const { subscriptions, ...rest } = s;
    const sub = subscriptions[0] || null;
    const isDateExpired = sub?.expiresAt && new Date(sub.expiresAt).getTime() < Date.now();
    const effectiveStatus = !sub
      ? 'NONE'
      : sub.status === 'CANCELLED'
        ? 'CANCELLED'
        : sub.status === 'EXPIRED' || isDateExpired
          ? 'EXPIRED'
          : sub.status;

    return {
      ...rest,
      subscription: sub,
      effectiveSubscriptionStatus: effectiveStatus,
    };
  });

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function upsertShopSubscription(actorUserId, shopIdRaw, input) {
  const shopId = parseBigIntId(shopIdRaw, 'shop ID');
  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop) {
    throw new AppError('Shop not found', 404);
  }

  const now = new Date();
  let expiresAt = null;
  if (input.durationDays) {
    expiresAt = new Date(now.getTime() + input.durationDays * 24 * 60 * 60 * 1000);
  } else if (input.expiresAt) {
    expiresAt = new Date(input.expiresAt);
  }

  const existing = await prisma.subscription.findFirst({
    where: { shopId },
    orderBy: { id: 'desc' },
  });

  const subscription = existing
    ? await prisma.subscription.update({
        where: { id: existing.id },
        data: {
          planName: input.planName,
          status: input.status,
          startsAt: now,
          expiresAt,
        },
      })
    : await prisma.subscription.create({
        data: {
          shopId,
          planName: input.planName,
          status: input.status,
          startsAt: now,
          expiresAt,
        },
      });

  await recordAuditLog({
    shopId,
    userId: actorUserId,
    action: 'SUBSCRIPTION_UPDATED',
    entityType: 'Subscription',
    entityId: subscription.id,
    metadata: {
      planName: input.planName,
      status: input.status,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
    },
  });

  return subscription;
}
