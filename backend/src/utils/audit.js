import { prisma } from '../config/prisma.js';

export async function recordAuditLog({
  tx = null,
  shopId = null,
  userId = null,
  action,
  entityType,
  entityId = null,
  metadata = null,
}) {
  const client = tx || prisma;
  try {
    await client.auditLog.create({
      data: {
        shopId,
        userId,
        action,
        entityType,
        entityId,
        metadata: metadata || undefined,
      },
    });
  } catch {
    // Audit logging should never crash a valid transaction if table is unavailable in unit tests
  }
}
