import { prisma } from '../../config/prisma.js';
import { AppError, parseBigIntId } from '../../utils/response.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import { recordAuditLog } from '../../utils/audit.js';

export function formatVariantLabel(variant) {
  if (!variant) return null;
  const parts = [];
  if (variant.size) parts.push(`Size: ${variant.size}`);
  if (variant.color) parts.push(`Color: ${variant.color}`);
  return parts.length ? parts.join(', ') : variant.sku || 'Variant';
}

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
      include: {
        variants: {
          where: { isActive: true },
          orderBy: { id: 'asc' },
        },
      },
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
  const safeThreshold = Number.isFinite(threshold) ? threshold : 5;

  const [products, lowVariants] = await Promise.all([
    prisma.product.findMany({
      where: {
        shopId: shop.id,
        isActive: true,
        stockQuantity: { lte: safeThreshold },
      },
      include: {
        variants: {
          where: { isActive: true },
        },
      },
      orderBy: { stockQuantity: 'asc' },
    }),
    prisma.productVariant.findMany({
      where: {
        shopId: shop.id,
        isActive: true,
        stockQuantity: { lte: safeThreshold },
        product: { isActive: true },
      },
      include: {
        product: { select: { id: true, productName: true, sku: true } },
      },
      orderBy: { stockQuantity: 'asc' },
    }),
  ]);

  // Combine base products (without active variants) + individual low-stock variants
  const result = [];
  for (const p of products) {
    if (!p.variants || p.variants.length === 0) {
      result.push(p);
    }
  }
  for (const v of lowVariants) {
    result.push({
      id: v.product.id,
      variantId: v.id,
      productName: `${v.product.productName} (${formatVariantLabel(v)})`,
      sku: v.sku || v.product.sku,
      stockQuantity: v.stockQuantity,
      isVariant: true,
      size: v.size,
      color: v.color,
    });
  }

  result.sort((a, b) => a.stockQuantity - b.stockQuantity);
  return result;
}

export async function getProduct(shopId, idRaw) {
  const id = parseBigIntId(idRaw, 'product ID');
  const product = await prisma.product.findFirst({
    where: { id, shopId },
    include: {
      variants: {
        where: { isActive: true },
        orderBy: { id: 'asc' },
      },
    },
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

  const incomingVariants = (input.variants || []).filter((v) => v.size || v.color || v.sku);
  const computedStock =
    incomingVariants.length > 0
      ? incomingVariants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0)
      : input.stockQuantity ?? 0;

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        shopId,
        productName: input.productName,
        sku: input.sku || null,
        description: input.description || null,
        price: input.price,
        purchasePrice: input.purchasePrice ?? null,
        stockQuantity: computedStock,
        isActive: input.isActive ?? true,
      },
    });

    const createdVariants = [];
    if (incomingVariants.length > 0) {
      for (const v of incomingVariants) {
        const variant = await tx.productVariant.create({
          data: {
            shopId,
            productId: product.id,
            size: v.size || null,
            color: v.color || null,
            sku: v.sku || null,
            price: v.price ?? null,
            purchasePrice: v.purchasePrice ?? null,
            stockQuantity: Number(v.stockQuantity) || 0,
            isActive: v.isActive ?? true,
          },
        });
        createdVariants.push(variant);

        if (variant.stockQuantity > 0) {
          await tx.inventoryMovement.create({
            data: {
              shopId,
              productId: product.id,
              variantId: variant.id,
              movementType: 'PURCHASE',
              quantity: variant.stockQuantity,
              referenceType: 'INITIAL_STOCK',
              referenceId: variant.id,
              note: `Initial stock for variant (${formatVariantLabel(variant)})`,
            },
          });
        }
      }
    } else if (product.stockQuantity > 0) {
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

    return { ...product, variants: createdVariants };
  });
}

export async function updateProduct(shopId, userId, idRaw, input) {
  const id = parseBigIntId(idRaw, 'product ID');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({
      where: { id, shopId },
      include: { variants: { where: { isActive: true } } },
    });
    if (!existing) {
      throw new AppError('Product not found', 404);
    }

    let nextStock = input.stockQuantity;

    if (Array.isArray(input.variants)) {
      const incoming = input.variants.filter((v) => v.size || v.color || v.sku);
      const keepIds = new Set();

      for (const v of incoming) {
        if (v.id) {
          const vid = parseBigIntId(v.id, 'variant ID');
          const prevVar = existing.variants.find((ev) => ev.id === vid);
          if (prevVar) {
            keepIds.add(vid.toString());
            await tx.productVariant.update({
              where: { id: vid },
              data: {
                size: v.size || null,
                color: v.color || null,
                sku: v.sku || null,
                price: v.price ?? null,
                purchasePrice: v.purchasePrice ?? null,
                stockQuantity: Number(v.stockQuantity) || 0,
                isActive: v.isActive ?? true,
              },
            });
            const delta = (Number(v.stockQuantity) || 0) - prevVar.stockQuantity;
            if (delta !== 0) {
              await tx.inventoryMovement.create({
                data: {
                  shopId,
                  productId: id,
                  variantId: vid,
                  movementType: 'ADJUSTMENT',
                  quantity: delta,
                  referenceType: 'VARIANT_EDIT',
                  referenceId: vid,
                  note: `Variant stock updated from ${prevVar.stockQuantity} to ${v.stockQuantity}`,
                },
              });
            }
            continue;
          }
        }

        const createdVar = await tx.productVariant.create({
          data: {
            shopId,
            productId: id,
            size: v.size || null,
            color: v.color || null,
            sku: v.sku || null,
            price: v.price ?? null,
            purchasePrice: v.purchasePrice ?? null,
            stockQuantity: Number(v.stockQuantity) || 0,
            isActive: true,
          },
        });
        keepIds.add(createdVar.id.toString());
        if (createdVar.stockQuantity > 0) {
          await tx.inventoryMovement.create({
            data: {
              shopId,
              productId: id,
              variantId: createdVar.id,
              movementType: 'PURCHASE',
              quantity: createdVar.stockQuantity,
              referenceType: 'VARIANT_CREATED',
              referenceId: createdVar.id,
              note: `Initial stock for variant (${formatVariantLabel(createdVar)})`,
            },
          });
        }
      }

      // Archive removed variants (never hard-delete to preserve order history)
      for (const ev of existing.variants) {
        if (!keepIds.has(ev.id.toString())) {
          await tx.productVariant.update({
            where: { id: ev.id },
            data: { isActive: false },
          });
        }
      }

      if (incoming.length > 0) {
        nextStock = incoming.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0);
      }
    }

    const updated = await tx.product.update({
      where: { id },
      data: {
        ...(input.productName !== undefined && { productName: input.productName }),
        ...(input.sku !== undefined && { sku: input.sku || null }),
        ...(input.description !== undefined && { description: input.description || null }),
        ...(input.price !== undefined && { price: input.price }),
        ...(input.purchasePrice !== undefined && { purchasePrice: input.purchasePrice }),
        ...(nextStock !== undefined && { stockQuantity: nextStock }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      },
      include: {
        variants: {
          where: { isActive: true },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!Array.isArray(input.variants) && input.stockQuantity !== undefined && input.stockQuantity !== existing.stockQuantity) {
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
