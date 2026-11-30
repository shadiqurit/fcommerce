import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function listProducts(shop, query) {
  const { page, limit, skip } = parsePagination(query);
  const search = (query.search || '').trim();

  const where = {
    shopId: shop.id,
  };

  if (query.includeArchived !== 'true') {
    where.isActive = true;
  } else if (query.isActive === 'true' || query.isActive === 'false') {
    where.isActive = query.isActive === 'true';
  }

  if (search) {
    where.OR = [
      { productName: { contains: search } },
      { sku: { contains: search } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export async function listLowStockProducts(shop, query) {
  const threshold = query.threshold !== undefined ? Number(query.threshold) : shop.lowStockThreshold ?? 5;
  return prisma.product.findMany({
    where: {
      shopId: shop.id,
      isActive: true,
      stockQuantity: { lte: Number.isFinite(threshold) ? threshold : 5 },
    },
    orderBy: { stockQuantity: 'asc' },
  });
}

export async function getProduct(shopId, idRaw) {
  const id = parseBigIntId(idRaw, 'product ID');
  const product = await prisma.product.findFirst({
    where: { id, shopId },
  });
  if (!product) {
    throw new AppError('Product not found', 404);
  }
  return product;
}

export async function createProduct(shopId, userId, input, plan = null) {
  if (plan?.maxProducts !== null && plan?.maxProducts !== undefined) {
    const activeCount = await prisma.product.count({
      where: { shopId, isActive: true },
    });
    if (activeCount >= plan.maxProducts) {
      throw new AppError(
        `Product limit reached: your ${plan.name} plan allows up to ${plan.maxProducts} active products. Please upgrade your plan.`,
        403
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        shopId,
        productName: input.productName,
        sku: input.sku || null,
        description: input.description || null,
        price: input.price,
        purchasePrice: input.purchasePrice ?? null,
        stockQuantity: input.stockQuantity ?? 0,
        isActive: input.isActive ?? true,
      },
    });

    if (product.stockQuantity > 0) {
      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId: product.id,
          movementType: 'PURCHASE',
          quantity: product.stockQuantity,
          referenceType: 'INITIAL_STOCK',
          referenceId: product.id,
          note: 'Initial stock on product creation',
        },
      });
    }

    await recordAuditLog({
      tx,
      shopId,
      userId,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product.id,
    });

    return product;
  });
}

export async function updateProduct(shopId, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'product ID');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({
      where: { id, shopId },
    });
    if (!existing) {
      throw new AppError('Product not found', 404);
    }

    const updated = await tx.product.update({
      where: { id },
      data: {
        ...(input.productName !== undefined && { productName: input.productName }),
        ...(input.sku !== undefined && { sku: input.sku || null }),
        ...(input.description !== undefined && { description: input.description || null }),
        ...(input.price !== undefined && { price: input.price }),
        ...(input.purchasePrice !== undefined && { purchasePrice: input.purchasePrice }),
        ...(input.stockQuantity !== undefined && { stockQuantity: input.stockQuantity }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      },
    });

    // Record stock delta if stockQuantity changed during edit (never silently change stock)
    if (input.stockQuantity !== undefined && input.stockQuantity !== existing.stockQuantity) {
      const delta = input.stockQuantity - existing.stockQuantity;
      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId: id,
          movementType: 'ADJUSTMENT',
          quantity: delta,
          referenceType: 'PRODUCT_EDIT',
          referenceId: id,
          note: `Stock updated from ${existing.stockQuantity} to ${input.stockQuantity}`,
        },
      });
    }

    await recordAuditLog({
      tx,
      shopId,
      userId,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: id,
    });

    return updated;
  });
}

export async function archiveProduct(shopId, userId, idRaw) {
  const id = parseBigIntId(idRaw, 'product ID');
  const existing = await prisma.product.findFirst({
    where: { id, shopId },
  });
  if (!existing) {
    throw new AppError('Product not found', 404);
  }

  // Never physically delete products referenced by orders; archive to preserve invoice history
  const archived = await prisma.product.update({
    where: { id },
    data: { isActive: false },
  });

  await recordAuditLog({
    shopId,
    userId,
    action: 'PRODUCT_ARCHIVED',
    entityType: 'Product',
    entityId: id,
  });

  return archived;
}
