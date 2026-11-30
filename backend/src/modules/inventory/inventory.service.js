import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { recordAuditLog } from '../../utils/audit.js';

/**
 * Atomically deducts stock for all catalog-linked items in an order.
 * Must be called inside a Prisma transaction.
 */
export async function deductStockForOrder(tx, shopId, orderId, items, note = 'Order confirmed stock deduction') {
  for (const item of items) {
    if (!item.productId) continue;

    if (item.variantId) {
      const varUpdated = await tx.productVariant.updateMany({
        where: {
          id: item.variantId,
          shopId,
          productId: item.productId,
          stockQuantity: { gte: item.quantity },
        },
        data: {
          stockQuantity: { decrement: item.quantity },
        },
      });

      if (varUpdated.count === 0) {
        const variant = await tx.productVariant.findFirst({
          where: { id: item.variantId, shopId },
        });
        if (!variant) {
          throw new AppError(`Product variant not found for item ${item.productName}`, 404);
        }
        throw new AppError(
          `Insufficient stock for "${item.productName}" (${item.variantLabel || 'variant'}). Available: ${variant.stockQuantity}, required: ${item.quantity}`,
          400
        );
      }

      // Keep parent product total stock synchronized
      await tx.product.updateMany({
        where: { id: item.productId, shopId, stockQuantity: { gte: item.quantity } },
        data: { stockQuantity: { decrement: item.quantity } },
      });

      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId: item.productId,
          variantId: item.variantId,
          movementType: 'SALE',
          quantity: -item.quantity,
          referenceType: 'ORDER',
          referenceId: orderId,
          note: `${note}${item.variantLabel ? ` [${item.variantLabel}]` : ''}`,
        },
      });
      continue;
    }

    const updated = await tx.product.updateMany({
      where: {
        id: item.productId,
        shopId,
        stockQuantity: { gte: item.quantity },
      },
      data: {
        stockQuantity: { decrement: item.quantity },
      },
    });

    if (updated.count === 0) {
      const prod = await tx.product.findFirst({ where: { id: item.productId, shopId } });
      if (!prod) {
        throw new AppError(`Product not found for item ${item.productName}`, 404);
      }
      throw new AppError(
        `Insufficient stock for "${prod.productName}". Available: ${prod.stockQuantity}, required: ${item.quantity}`,
        400
      );
    }

    await tx.inventoryMovement.create({
      data: {
        shopId,
        productId: item.productId,
        movementType: 'SALE',
        quantity: -item.quantity,
        referenceType: 'ORDER',
        referenceId: orderId,
        note,
      },
    });
  }
}

/**
 * Atomically restores stock for all catalog-linked items in an order.
 * Must be called inside a Prisma transaction.
 */
export async function restoreStockForOrder(tx, shopId, orderId, items, note = 'Order cancelled/returned stock restoration') {
  for (const item of items) {
    if (!item.productId) continue;

    if (item.variantId) {
      await tx.productVariant.updateMany({
        where: { id: item.variantId, shopId },
        data: { stockQuantity: { increment: item.quantity } },
      });
      await tx.product.updateMany({
        where: { id: item.productId, shopId },
        data: { stockQuantity: { increment: item.quantity } },
      });
      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId: item.productId,
          variantId: item.variantId,
          movementType: 'SALE_RETURN',
          quantity: item.quantity,
          referenceType: 'ORDER',
          referenceId: orderId,
          note: `${note}${item.variantLabel ? ` [${item.variantLabel}]` : ''}`,
        },
      });
      continue;
    }

    await tx.product.updateMany({
      where: {
        id: item.productId,
        shopId,
      },
      data: {
        stockQuantity: { increment: item.quantity },
      },
    });

    await tx.inventoryMovement.create({
      data: {
        shopId,
        productId: item.productId,
        movementType: 'SALE_RETURN',
        quantity: item.quantity,
        referenceType: 'ORDER',
        referenceId: orderId,
        note,
      },
    });
  }
}

export async function getInventorySummary(shop, query) {
  const threshold = shop.lowStockThreshold ?? 5;
  const search = (query.search || '').trim();

  const where = {
    shopId: shop.id,
    isActive: true,
    ...(search
      ? {
          OR: [{ productName: { contains: search } }, { sku: { contains: search } }],
        }
      : {}),
  };

  const products = await prisma.product.findMany({
    where,
    orderBy: [{ stockQuantity: 'asc' }, { productName: 'asc' }],
  });

  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of products) {
    totalUnits += p.stockQuantity;
    if (p.stockQuantity <= 0) outOfStockCount += 1;
    if (p.stockQuantity <= threshold) lowStockCount += 1;
  }

  return {
    summary: {
      totalProducts: products.length,
      totalUnits,
      lowStockCount,
      outOfStockCount,
      lowStockThreshold: threshold,
      stockDeductionRule: shop.stockDeductionRule,
    },
    products,
  };
}

export async function listInventoryMovements(shopId, query) {
  const { page, limit, skip } = parsePagination(query);
  const where = { shopId };

  if (query.productId) {
    where.productId = parseBigIntId(query.productId, 'product ID');
  }
  if (query.movementType) {
    where.movementType = query.movementType;
  }

  const [items, total] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where,
      include: {
        product: {
          select: { id: true, productName: true, sku: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.inventoryMovement.count({ where }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function createStockAdjustment(shopId, userId, input) {
  const productId = parseBigIntId(input.productId, 'product ID');

  // For PURCHASE, RESTOCK, SALE_RETURN quantity must be positive; ADJUSTMENT can be positive or negative
  let delta = input.quantity;
  if (['PURCHASE', 'RESTOCK', 'SALE_RETURN'].includes(input.movementType) && delta < 0) {
    throw new AppError(`Quantity must be positive for ${input.movementType}`, 400);
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: productId, shopId },
    });
    if (!product) {
      throw new AppError('Product not found', 404);
    }

    if (delta < 0) {
      const absDelta = Math.abs(delta);
      const res = await tx.product.updateMany({
        where: {
          id: productId,
          shopId,
          stockQuantity: { gte: absDelta },
        },
        data: {
          stockQuantity: { decrement: absDelta },
        },
      });
      if (res.count === 0) {
        throw new AppError(
          `Cannot reduce stock below 0. Current stock: ${product.stockQuantity}`,
          400
        );
      }
    } else {
      await tx.product.update({
        where: { id: productId },
        data: {
          stockQuantity: { increment: delta },
        },
      });
    }

    const movement = await tx.inventoryMovement.create({
      data: {
        shopId,
        productId,
        movementType: input.movementType,
        quantity: delta,
        referenceType: 'MANUAL_ADJUSTMENT',
        referenceId: userId,
        note: input.note || null,
      },
      include: {
        product: {
          select: { id: true, productName: true, sku: true, stockQuantity: true },
        },
      },
    });

    await recordAuditLog({
      tx,
      shopId,
      userId,
      action: 'INVENTORY_ADJUSTED',
      entityType: 'Product',
      entityId: productId,
      metadata: { movementType: input.movementType, delta },
    });

    return movement;
  });
}
