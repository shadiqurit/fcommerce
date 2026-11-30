import { prisma } from '../config/prisma.js';
import { AppError, parseBigIntId } from '../utils/response.js';

/**
 * Resolves and verifies the active shop for the authenticated user.
 * SECURITY: Never trusts shop_id from body or query parameters.
 * Always verifies membership in shop_members for req.user.id.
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

      // If caller explicitly requested a shop via X-Shop-Id and isn't a member, deny immediately
      if (!membership && headerShopId !== undefined && headerShopId !== '') {
        throw new AppError('You do not have access to this shop', 403);
      }
    }

    // Fallback to user's first accessible shop if activeShopId wasn't set or was deleted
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

    req.shop = membership.shop;
    req.shopRole = membership.role;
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
