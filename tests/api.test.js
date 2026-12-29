import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

test('end-to-end API enforces auth separation, OTP, live stock, invoices, and auto-delivery', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'nova-test-'));
  const port = 43000 + Math.floor(Math.random() * 10000);
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      DATA_FILE: path.join(dir, 'store.json'),
      MONGO_URI: '',
      SMTP_HOST: '',
      ALLOW_DEV_OTP_PREVIEW: 'true',
      ADMIN_LOGIN_EMAIL: 'admin@nova.example',
      ADMIN_LOGIN_PASSWORD: 'TestPassword!1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stderr.on('data', c => (output += c));

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('API startup timed out: ' + output)), 15000);
      child.stdout.on('data', c => {
        if (String(c).includes('listening')) {
          clearTimeout(timeout);
          resolve();
        }
      });
      child.on('exit', code => {
        clearTimeout(timeout);
        reject(new Error('API exited ' + code + ' ' + output));
      });
    });

    const base = `http://127.0.0.1:${port}/api`;
    async function call(url, method = 'GET', body = null, headers = {}) {
      const r = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      let data = null;
      if ((r.headers.get('content-type') || '').includes('application/json')) data = await r.json();
      return { status: r.status, data, res: r };
    }

    // 1. Catalog seeded with 160+ real products
    const productsRes = await call('/products');
    assert.equal(productsRes.status, 200);
    assert.ok(productsRes.data.length >= 150, `Expected 150+ products, got ${productsRes.data.length}`);

    // 2. Protected routes reject anonymous callers
    assert.equal((await call('/admin/overview')).status, 401);
    assert.equal((await call('/user/orders')).status, 401);
    assert.equal((await call('/orders', 'POST', {})).status, 401, 'Order placement must follow the OTP login branch in the shopping workflow.');

    // 3. Independent User OTP login
    const otpReq = await call('/auth/otp/request', 'POST', {
      email: 'customer@example.com',
      profile: { name: 'Customer', age: 30, gender: 'Prefer not to say' }
    });
    assert.equal(otpReq.status, 200);
    assert.match(otpReq.data.devOtp, /^\d{6}$/);

    const otpVer = await call('/auth/otp/verify', 'POST', { email: 'customer@example.com', otp: otpReq.data.devOtp });
    assert.equal(otpVer.status, 200);
    const userHeaders = { 'X-User-Token': otpVer.data.token };

    // Login sync must not duplicate a cached cart when the same data is merged again.
    const cartProduct = productsRes.data.find(p => p.variants?.some(v => v.stock > 0));
    const cartVariant = cartProduct.variants.find(v => v.stock > 0);
    const cachedCart = [{ productId: cartProduct.id, colour: cartVariant.colour, size: cartVariant.size, quantity: 2 }];
    const firstMerge = await call('/user/cart', 'PUT', { items: cachedCart, merge: true }, userHeaders);
    const repeatedMerge = await call('/user/cart', 'PUT', { items: cachedCart, merge: true }, userHeaders);
    assert.deepEqual(repeatedMerge.data.items, firstMerge.data.items);

    // Customer token CANNOT access admin APIs
    assert.equal((await call('/admin/overview', 'GET', null, userHeaders)).status, 401);

    // 4. Independent Admin login (simultaneous!)
    const adminLogin = await call('/auth/admin/login', 'POST', { email: 'admin@nova.example', password: 'TestPassword!1' });
    assert.equal(adminLogin.status, 200);
    const adminHeaders = { 'X-Admin-Token': adminLogin.data.token };

    // Both sessions remain simultaneously valid
    assert.equal((await call('/auth/user/me', 'GET', null, userHeaders)).status, 200);
    assert.equal((await call('/auth/admin/me', 'GET', null, adminHeaders)).status, 200);

    // 5. Mandatory live stock-to-0 test scenario
    const p = productsRes.data[0];
    const v = p.variants[0];
    const items = [{ productId: p.id, colour: v.colour, size: v.size, quantity: 1 }];
    assert.equal((await call('/cart/quote', 'POST', { items })).status, 200);

    const zeroed = { ...p, variants: p.variants.map((x, i) => (i === 0 ? { ...x, stock: 0 } : x)) };
    assert.equal((await call(`/admin/products/${p.id}`, 'PUT', zeroed, adminHeaders)).status, 200);
    assert.equal((await call('/cart/quote', 'POST', { items })).status, 409);

    // Restore stock
    assert.equal((await call(`/admin/products/${p.id}`, 'PUT', p, adminHeaders)).status, 200);

    // 6. Successful order + ownership-checked PDF invoice
    const address = { line: '1 Test Lane', city: 'Pune', state: 'Maharashtra', country: 'India', pin: '411001' };
    const orderRes = await call(
      '/orders',
      'POST',
      {
        requestId: 'api-test-1',
        payment: 'success',
        items,
        customer: { name: 'Test User', email: 'customer@example.com', mobile: '9999999999', shipping: address, billing: address }
      },
      userHeaders
    );
    assert.equal(orderRes.status, 201);
    const order = orderRes.data;

    // Anonymous invoice download blocked; owner allowed; admin allowed
    assert.equal((await call(`/invoices/${order.id}`)).status, 401);
    const invUser = await fetch(`${base}/invoices/${order.id}`, { headers: userHeaders });
    assert.equal(invUser.status, 200);
    assert.equal(invUser.headers.get('content-type'), 'application/pdf');
    const invAdmin = await fetch(`${base}/invoices/${order.id}`, { headers: adminHeaders });
    assert.equal(invAdmin.status, 200);

    // 7. Auto-delivery scheduler test (1 second)
    const settings = (await call('/admin/overview', 'GET', null, adminHeaders)).data.settings;
    await call('/admin/settings', 'PUT', { ...settings, deliveryDuration: 1, deliveryUnit: 'seconds' }, adminHeaders);
    assert.equal(
      (await call(`/admin/orders/${order.id}/ship`, 'POST', { trackingId: 'TEST123', link: 'https://example.com/track' }, adminHeaders)).status,
      200
    );
    await new Promise(r => setTimeout(r, 2500));
    const userOrder = await call(`/user/orders/${order.id}`, 'GET', null, userHeaders);
    assert.equal(userOrder.status, 200);
    assert.equal(userOrder.data.status, 'Delivered');
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    await rm(dir, { recursive: true, force: true });
  }
});
