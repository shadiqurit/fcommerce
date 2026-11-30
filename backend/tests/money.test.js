import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toPaisa,
  fromPaisa,
  calculateOrderTotals,
  computePaymentStatus,
} from '../src/utils/money.js';

test('Decimal-safe paisa conversion avoids floating point bugs', () => {
  const sum = toPaisa('0.10') + toPaisa('0.20');
  assert.equal(fromPaisa(sum), '0.30');

  const price = toPaisa('1299.99');
  assert.equal(fromPaisa(price * 3n), '3899.97');
});

test('calculateOrderTotals computes subtotal, discount, delivery, advance, due accurately', () => {
  const result = calculateOrderTotals({
    items: [
      { productName: 'Sharee', quantity: 2, unitPrice: '1450.50' },
      { productName: 'Gift Box', quantity: 1, unitPrice: '150.00' },
    ],
    discount: '100.00',
    deliveryCharge: '120.00',
    paidAmount: '500.00',
  });

  // 2 * 1450.50 + 150.00 = 3051.00
  assert.equal(result.subtotal, '3051.00');
  // 3051.00 - 100.00 + 120.00 = 3071.00
  assert.equal(result.totalAmount, '3071.00');
  // 3071.00 - 500.00 = 2571.00
  assert.equal(result.dueAmount, '2571.00');
  assert.equal(result.paymentStatus, 'PARTIAL');
});

test('calculateOrderTotals rejects discount > subtotal and overpayment > total', () => {
  assert.throws(
    () =>
      calculateOrderTotals({
        items: [{ productName: 'Item', quantity: 1, unitPrice: '100.00' }],
        discount: '150.00',
        deliveryCharge: '60.00',
        paidAmount: '0.00',
      }),
    /Discount cannot exceed subtotal/
  );

  assert.throws(
    () =>
      calculateOrderTotals({
        items: [{ productName: 'Item', quantity: 1, unitPrice: '100.00' }],
        discount: '0.00',
        deliveryCharge: '60.00',
        paidAmount: '200.00',
      }),
    /exceed order total/
  );
});

test('computePaymentStatus returns UNPAID, PARTIAL, PAID correctly', () => {
  assert.equal(computePaymentStatus('1000.00', '0.00'), 'UNPAID');
  assert.equal(computePaymentStatus('1000.00', '350.00'), 'PARTIAL');
  assert.equal(computePaymentStatus('1000.00', '1000.00'), 'PAID');
});
