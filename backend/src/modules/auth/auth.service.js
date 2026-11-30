import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { signToken } from '../../middleware/auth.js';
import { AppError } from '../../utils/response.js';
import { recordAuditLog } from '../../utils/audit.js';

const BCRYPT_ROUNDS = 10;

async function buildUserSession(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      activeShopId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const memberships = await prisma.shopMember.findMany({
    where: { userId },
    include: { shop: true },
    orderBy: { createdAt: 'asc' },
  });

  const shops = memberships.map((m) => ({
    ...m.shop,
    role: m.role,
  }));

  let activeShop = shops.find((s) => user.activeShopId && s.id === user.activeShopId) || shops[0] || null;

  return {
    user,
    shops,
    activeShop,
  };
}

export async function registerUser(input) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        phone: input.phone || null,
      },
    });

    if (input.shopName) {
      const shop = await tx.shop.create({
        data: {
          userId: user.id,
          shopName: input.shopName,
          facebookPageName: input.facebookPageName || null,
          phone: input.phone || null,
          currency: 'BDT',
        },
      });

      await tx.shopMember.create({
        data: {
          shopId: shop.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      await tx.subscription.create({
        data: {
          shopId: shop.id,
          planName: 'FREE_MVP',
          startsAt: new Date(),
          status: 'ACTIVE',
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { activeShopId: shop.id },
      });

      await recordAuditLog({
        tx,
        shopId: shop.id,
        userId: user.id,
        action: 'USER_REGISTERED_WITH_SHOP',
        entityType: 'Shop',
        entityId: shop.id,
      });
    } else {
      await recordAuditLog({
        tx,
        userId: user.id,
        action: 'USER_REGISTERED',
        entityType: 'User',
        entityId: user.id,
      });
    }

    return user;
  });

  const session = await buildUserSession(createdUser.id);
  const token = signToken(createdUser);
  return { token, ...session };
}

export async function loginUser({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password', 401);
  }

  const session = await buildUserSession(user.id);
  const token = signToken(user);

  await recordAuditLog({
    shopId: session.activeShop?.id || null,
    userId: user.id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
  });

  return { token, ...session };
}

export async function getMe(userId) {
  return buildUserSession(userId);
}

export async function updateProfile(userId, input) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const updateData = {};
  if (input.name !== undefined) updateData.name = input.name;
  if (input.phone !== undefined) updateData.phone = input.phone || null;

  if (input.newPassword) {
    if (!input.currentPassword) {
      throw new AppError('Current password is required to set a new password', 400);
    }
    const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError('Current password is incorrect', 400);
    }
    updateData.passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  }

  await prisma.user.update({
    where: { id: userId },
    data: updateData,
  });

  return buildUserSession(userId);
}
