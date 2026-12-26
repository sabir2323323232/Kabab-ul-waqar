import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateItemsTotal,
  calculateOrderRewardPoints,
  canRedeemVoucher,
  formatCouponCode,
  mergeOrderItems,
  REGISTER_BONUS_POINTS,
  validateOrderIdentity,
  validateRegistration,
} from './orderMath';

test('registration bonus is strictly 5 points', () => {
  assert.equal(REGISTER_BONUS_POINTS, 5);
});

test('calculateItemsTotal sums prices times quantities safely', () => {
  assert.equal(
    calculateItemsTotal([
      { menuItemId: 'pao', name: 'Pao Kabab', price: 350, quantity: 1 },
      { menuItemId: 'raita', name: 'Raita', price: 70, quantity: 2 },
      { menuItemId: 'pepsi', name: 'Pepsi', price: 120, quantity: 1 },
    ]),
    610
  );
  assert.equal(calculateItemsTotal([]), 0);
});

test('validateOrderIdentity requires both customer name and table name', () => {
  assert.ok(validateOrderIdentity('', 'Table 2'));
  assert.ok(validateOrderIdentity('Ali', ''));
  assert.equal(validateOrderIdentity('Waqar Ali', 'Table 4'), null);
});

test('validateRegistration validates name, phone, email, and city', () => {
  const invalid = validateRegistration({ name: 'A', phone: '123', email: 'bad', city: '' });
  assert.ok(invalid.name);
  assert.ok(invalid.phone);
  assert.ok(invalid.email);
  assert.ok(invalid.city);

  const valid = validateRegistration({
    name: 'Sabir Khan',
    phone: '0300-1234567',
    email: 'sabir@example.com',
    city: 'Karachi',
  });
  assert.equal(Object.keys(valid).length, 0);
});

test('mergeOrderItems combines identical line items across orders', () => {
  const merged = mergeOrderItems([
    {
      id: '1',
      customerId: 'c1',
      customerName: 'Ali',
      tableName: 'Table 1',
      items: [{ menuItemId: 'k50', name: '50 Wala Kabab', price: 50, quantity: 2 }],
      customNote: '',
      totalAmount: 100,
      status: 'pending',
      createdAt: 1,
      updatedAt: 1,
      source: 'menu',
    },
    {
      id: '2',
      customerId: 'c1',
      customerName: 'Ali',
      tableName: 'Table 1',
      items: [
        { menuItemId: 'k50', name: '50 Wala Kabab', price: 50, quantity: 3 },
        { menuItemId: 'raita', name: 'Raita', price: 70, quantity: 1 },
      ],
      customNote: '',
      totalAmount: 220,
      status: 'preparing',
      createdAt: 2,
      updatedAt: 2,
      source: 'menu',
    },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((i) => i.menuItemId === 'k50')?.quantity, 5);
});

test('reward vouchers require 1000+ points', () => {
  assert.equal(calculateOrderRewardPoints(250), 25);
  assert.equal(canRedeemVoucher(999, 1000), false);
  assert.equal(canRedeemVoucher(1000, 1000), true);
  assert.match(formatCouponCode('free-raita', 12345), /^KWQ-FREE-\d{4}$/);
});
