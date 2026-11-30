/**
 * Decimal-safe monetary utilities using integer paisa (1 BDT = 100 paisa).
 * Never uses binary floating-point arithmetic for authoritative financial calculations.
 */

export function toPaisa(value) {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'bigint') return value;

  const str = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    throw new Error(`Invalid monetary value: ${value}`);
  }

  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  // Round half-up if more than 2 decimal digits
  const paddedFrac = fracPart.padEnd(3, '0');
  let cents = BigInt(paddedFrac.slice(0, 2));
  const thirdDigit = Number(paddedFrac[2]);
  if (thirdDigit >= 5) {
    cents += 1n;
  }

  const paisa = BigInt(wholePart) * 100n + cents;
  return negative ? -paisa : paisa;
}

export function fromPaisa(paisa) {
  const val = typeof paisa === 'bigint' ? paisa : BigInt(paisa);
  const negative = val < 0n;
  const abs = negative ? -val : val;
  const whole = abs / 100n;
  const cents = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${cents}`;
}

export function fromPaisaNumber(paisa) {
  return Number(fromPaisa(paisa));
}

export function addPaisa(...values) {
  return values.reduce((acc, v) => acc + toPaisa(v), 0n);
}

export function subPaisa(a, b) {
  return toPaisa(a) - toPaisa(b);
}

export function mulPaisa(unitPrice, quantity) {
  const qty = BigInt(quantity);
  return toPaisa(unitPrice) * qty;
}

export function calculateOrderTotals({ items, discount = 0, deliveryCharge = 0, paidAmount = 0 }) {
  let subtotalPaisa = 0n;
  const normalizedItems = items.map((item) => {
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new Error('Item quantity must be a positive integer');
    }
    const unitPricePaisa = toPaisa(item.unitPrice);
    if (unitPricePaisa < 0n) {
      throw new Error('Item unit price cannot be negative');
    }
    const totalPricePaisa = unitPricePaisa * BigInt(qty);
    subtotalPaisa += totalPricePaisa;

    return {
      ...item,
      quantity: qty,
      unitPrice: fromPaisa(unitPricePaisa),
      totalPrice: fromPaisa(totalPricePaisa),
    };
  });

  const discountPaisa = toPaisa(discount);
  const deliveryChargePaisa = toPaisa(deliveryCharge);
  const paidPaisa = toPaisa(paidAmount);

  if (discountPaisa < 0n) {
    throw new Error('Discount cannot be negative');
  }
  if (discountPaisa > subtotalPaisa) {
    throw new Error('Discount cannot exceed subtotal');
  }
  if (deliveryChargePaisa < 0n) {
    throw new Error('Delivery charge cannot be negative');
  }
  if (paidPaisa < 0n) {
    throw new Error('Payment amount cannot be negative');
  }

  const totalPaisa = subtotalPaisa - discountPaisa + deliveryChargePaisa;
  if (paidPaisa > totalPaisa) {
    throw new Error('Advance or total payment cannot exceed order total');
  }

  const duePaisa = totalPaisa - paidPaisa;
  const paymentStatus = computePaymentStatus(totalPaisa, paidPaisa);

  return {
    items: normalizedItems,
    subtotal: fromPaisa(subtotalPaisa),
    discount: fromPaisa(discountPaisa),
    deliveryCharge: fromPaisa(deliveryChargePaisa),
    totalAmount: fromPaisa(totalPaisa),
    advanceAmount: fromPaisa(paidPaisa),
    dueAmount: fromPaisa(duePaisa),
    paymentStatus,
  };
}

export function computePaymentStatus(totalAmount, totalPaid) {
  const totalPaisa = toPaisa(totalAmount);
  const paidPaisa = toPaisa(totalPaid);

  if (paidPaisa <= 0n) {
    return totalPaisa === 0n ? 'PAID' : 'UNPAID';
  }
  if (paidPaisa >= totalPaisa) {
    return 'PAID';
  }
  return 'PARTIAL';
}
