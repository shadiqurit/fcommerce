/**
 * Concurrency-safe per-shop order and invoice number generator.
 * Uses an atomic upsert + increment on shop_sequences inside a database transaction
 * instead of COUNT(*) + 1.
 */
export async function nextShopSequence(tx, shopId, sequenceType, date = new Date()) {
  const prefix = sequenceType === 'INVOICE' ? 'INV' : 'ORD';

  const seq = await tx.shopSequence.upsert({
    where: {
      shopId_sequenceType: {
        shopId,
        sequenceType,
      },
    },
    update: {
      lastValue: { increment: 1n },
    },
    create: {
      shopId,
      sequenceType,
      prefix,
      lastValue: 1n,
    },
  });

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const padded = seq.lastValue.toString().padStart(5, '0');
  return `${seq.prefix}-${year}${month}-${padded}`;
}
