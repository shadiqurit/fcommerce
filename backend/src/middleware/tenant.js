import { prisma } from '../config/prisma.js';
import { getPlanConfig, isSubscriptionActive } from '../config/plans.js';
import { AppError, parseBigIntId } from '../utils/response.js';

/**
 * Resolves and verifies the active shop for the authenticated user,
 * enforces active SaaS subscription status, and attaches req.plan limits.
 */
export async function requireActiveShop(req, _res, next) {
  try {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const headerShopId = req.headers['x-shop-id'];
    let targetShopId = null;

    if (headerShopId !== undefined && headerShopId !== '') {
      targetShopId = parseBigIntId(headerShopId, 'X-Shop-Id header');
    } else if (req.user.activeShopId) {
      targetShopId = req.user.activeShopId;
    }

    let membership = null;

    if (targetShopId !== null) {
      membership = await prisma.shopMember.findUnique({
        where: {
          shopId_userId: {
            shopId: targetShopId,
            userId: req.user.id,
          },
        },
        include: {
          shop: true,
        },
      });

      if (!membership && headerShopId !== undefined && headerShopId !== '') {
        throw new AppError('You do not have access to this shop', 403);
      }
    }

    if (!membership) {
      membership = await prisma.shopMember.findFirst({
        where: { userId: req.user.id },
        include: { shop: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    if (!membership || !membership.shop) {
      throw new AppError('No active shop found. Please create a shop first.', 400);
    }

    // Enforce SaaS Subscription Status
    const subscription = await prisma.subscription.findFirst({
      where: { shopId: membership.shop.id },
      orderBy: { id: 'desc' },
    });

    if (subscription && !isSubscriptionActive(subscription)) {
      throw new AppError(
        'Your shop SaaS subscription is expired or inactive. Please contact admin to activate your plan.',
        402
      );
    }

    req.shop = membership.shop;
    req.shopRole = membership.role;
    req.subscription = subscription || null;
    req.plan = getPlanConfig(subscription?.planName || 'FREE');
    next();
  } catch (err) {
    next(err);
  }
}

export function requireShopRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.shopRole || !allowedRoles.includes(req.shopRole)) {
      return next(new AppError('Insufficient shop permissions for this action', 403));
    }
    return next();
  };
}

export function requirePlanFeature(featureKey) {
  return (req, _res, next) => {
    const plan = req.plan || getPlanConfig('FREE');
    if (!plan.features?.[featureKey]) {
      return next(
        new AppError(
          `Your current plan (${plan.name}) does not include ${featureKey}. Please upgrade to Starter, Pro, or Enterprise.`,
          403
        )
      );
    }
    return next();
  };
}
