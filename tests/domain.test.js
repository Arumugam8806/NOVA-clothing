import test from 'node:test';
import assert from 'node:assert/strict';
import { editorialProducts, defaultSettings, defaultAdminAccount } from '../server/catalog.js';
import {
  quote,
  validateCart,
  makeOrder,
  updateOrder,
  deliverDue,
  salesReport,
  requestOtp,
  verifyOtp,
  loginAdmin,
  findSession
} from '../server/domain.js';

function fixture() {
  return {
    products: editorialProducts(),
    orders: [],
    users: [],
    admins: [defaultAdminAccount()],
    sessions: [],
    otps: [],
    wishlists: [],
    carts: [],
    outbox: [],
    settings: { ...defaultSettings }
  };
}

function orderBody(s, payment = 'success') {
  const p = s.products[0];
  const v = p.variants[0];
  const address = { line: '1 Studio Lane', city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001' };
  return {
    requestId: 'test-' + payment,
    payment,
    items: [{ productId: p.id, colour: v.colour, size: v.size, quantity: 1 }],
    customer: { name: 'Test Customer', email: 'customer@example.com', mobile: '9999999999', shipping: address, billing: address }
  };
}

test('quotes use current prices and combine duplicate variants', () => {
  const s = fixture();
  const b = orderBody(s);
  const q = quote(s.products, [...b.items, ...b.items], s.settings);
  assert.equal(q.lines.length, 1);
  assert.equal(q.lines[0].quantity, 2);
  assert.equal(q.subtotal, s.products[0].price * 2);
  assert.equal(q.tax, q.subtotal * 0.05);
});

test('validateCart reports out-of-stock issues without throwing', () => {
  const s = fixture();
  const b = orderBody(s);
  s.products[0].variants[0].stock = 0;
  const v = validateCart(s.products, b.items, s.settings);
  assert.equal(v.valid, false);
  assert.equal(v.issues.length, 1);
  assert.equal(v.issues[0].reason, 'out_of_stock');
});

test('stock changed after cart is rejected at order placement', () => {
  const s = fixture();
  const b = orderBody(s);
  quote(s.products, b.items, s.settings);
  s.products[0].variants[0].stock = 0;
  assert.throws(() => makeOrder(s, b), /stock/);
  assert.equal(s.orders.length, 0);
});

test('successful orders deduct once and retries do not duplicate', () => {
  const s = fixture();
  const b = orderBody(s);
  const o = makeOrder(s, b);
  assert.equal(s.products[0].variants[0].stock, 4);
  assert.equal(makeOrder(s, b).id, o.id);
  assert.equal(s.orders.length, 1);
  assert.equal(s.outbox.length, 1);
  assert.ok(o.invoice);
});

test('failed orders can be approved once after rechecking inventory', () => {
  const s = fixture();
  const o = makeOrder(s, orderBody(s, 'failed'));
  assert.equal(s.products[0].variants[0].stock, 5);
  assert.equal(o.invoice, null);
  updateOrder(s, o.id, 'approve', {}, 'admin@nova.example');
  assert.equal(o.payment, 'success');
  assert.equal(s.products[0].variants[0].stock, 4);
  assert.throws(() => updateOrder(s, o.id, 'approve', {}, 'admin@nova.example'));
  assert.ok(o.invoice);
});

test('failed order cancellation never deducts stock or generates invoice', () => {
  const s = fixture();
  const o = makeOrder(s, orderBody(s, 'failed'));
  updateOrder(s, o.id, 'cancel', {}, 'admin@nova.example');
  assert.equal(o.status, 'Cancelled');
  assert.equal(o.invoice, null);
  assert.equal(s.products[0].variants[0].stock, 5);
  assert.equal(salesReport(s.orders).total, 0);
});

test('shipment schedules a single delivery and notification', () => {
  const s = fixture();
  s.settings.deliveryDuration = 2;
  s.settings.deliveryUnit = 'minutes';
  const o = makeOrder(s, orderBody(s));
  updateOrder(s, o.id, 'ship', { trackingId: 'NOVA123', link: 'https://example.com/track' }, 'admin@nova.example');
  assert.equal(deliverDue(s, Date.parse(o.deliverAt) - 1), 0);
  assert.equal(deliverDue(s, Date.parse(o.deliverAt)), 1);
  assert.equal(o.status, 'Delivered');
  const count = s.outbox.length;
  assert.equal(deliverDue(s, Date.parse(o.deliverAt) + 1000), 0);
  assert.equal(s.outbox.length, count);
});

test('approval fails when stock was removed by admin', () => {
  const s = fixture();
  const o = makeOrder(s, orderBody(s, 'failed'));
  s.products[0].variants[0].stock = 0;
  assert.throws(() => updateOrder(s, o.id, 'approve', {}, 'admin@nova.example'), /stock/);
  assert.equal(o.payment, 'failed');
});

test('email OTP verifies once, enforces max attempts lockout, and expires automatically', () => {
  const s = fixture();
  const t0 = Date.now();
  const req = requestOtp(s, 'buyer@example.com', t0, { name: 'Buyer', age: 30, gender: 'Prefer not to say' });
  assert.match(req.otpCode, /^\d{6}$/);

  // 3 invalid attempts -> 10 minute lockout
  assert.throws(() => verifyOtp(s, 'buyer@example.com', '000000', t0 + 1000), /2 attempts/);
  assert.throws(() => verifyOtp(s, 'buyer@example.com', '000000', t0 + 2000), /1 attempt/);
  assert.throws(() => verifyOtp(s, 'buyer@example.com', '000000', t0 + 3000), /locked/i);

  // Blocked while locked
  assert.throws(() => requestOtp(s, 'buyer@example.com', t0 + 60_000, { name: 'Buyer', age: 30, gender: 'Prefer not to say' }), /locked/i);

  // Automatically unlocked after 10 minutes
  const req2 = requestOtp(s, 'buyer@example.com', t0 + 11 * 60_000, { name: 'Buyer', age: 30, gender: 'Prefer not to say' });
  const ok = verifyOtp(s, 'buyer@example.com', req2.otpCode, t0 + 11 * 60_000 + 1000);
  assert.ok(ok.token);
  assert.equal(ok.user.email, 'buyer@example.com');

  // Single-use invalidation
  assert.throws(() => verifyOtp(s, 'buyer@example.com', req2.otpCode, t0 + 11 * 60_000 + 2000), /already been used/i);
});

test('independent user and admin sessions cannot cross roles', () => {
  const s = fixture();
  const req = requestOtp(s, 'buyer@example.com', Date.now(), { name: 'Buyer', age: 30, gender: 'Prefer not to say' });
  const userAuth = verifyOtp(s, 'buyer@example.com', req.otpCode);
  const adminAuth = loginAdmin(s, 'admin@nova.example', 'NovaAdmin@2026');

  assert.ok(findSession(s, userAuth.token, 'user'));
  assert.equal(findSession(s, userAuth.token, 'admin'), null);
  assert.ok(findSession(s, adminAuth.token, 'admin'));
  assert.equal(findSession(s, adminAuth.token, 'user'), null);
});
