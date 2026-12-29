import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { initialize, read, change, close } from './store.js';
import {
  Problem,
  quote,
  validateCart,
  makeOrder,
  updateOrder,
  deliverDue,
  salesReport,
  units,
  requestOtp,
  verifyOtp,
  loginAdmin,
  findSession,
  sanitizeUser,
  normalizeEmail,
  EMAIL_REGEX,
  GSTIN_REGEX
} from './domain.js';
import {
  USER_COOKIE,
  ADMIN_COOKIE,
  USER_HEADER,
  ADMIN_HEADER,
  readToken,
  setCookie,
  clearCookie
} from './security.js';
import { flushMail, isEmailConfigured } from './mail.js';
import { streamInvoice } from './invoice.js';
import { allowedProductType } from './catalog.js';

const app = express();
const allowedOrigins = new Set(
  String(process.env.FRONTEND_URL || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowed = origin && allowedOrigins.has(origin.replace(/\/$/, ''));
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-User-Token, X-Admin-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(allowed ? 204 : 403);
  next();
});
app.use(express.json({ limit: '4mb' }));

await initialize();

// Simple in-memory IP rate limiter for auth endpoints
const rateBuckets = new Map();
function rateLimit(key, max, windowMs) {
  return (req, res, next) => {
    const k = `${key}:${req.ip || 'local'}`;
    const now = Date.now();
    const list = (rateBuckets.get(k) || []).filter(ts => now - ts < windowMs);
    if (list.length >= max) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    list.push(now);
    rateBuckets.set(k, list);
    next();
  };
}

function getAuthUser(req) {
  const token = readToken(req, USER_COOKIE, USER_HEADER);
  return findSession(read(), token, 'user');
}

function getAuthAdmin(req) {
  const token = readToken(req, ADMIN_COOKIE, ADMIN_HEADER);
  return findSession(read(), token, 'admin');
}

function requireUser(req, res, next) {
  const auth = getAuthUser(req);
  if (!auth) throw new Problem('Please sign in with your email OTP to continue.', 401);
  req.user = auth.user;
  req.userSession = auth.session;
  next();
}

function requireAdmin(req, res, next) {
  const auth = getAuthAdmin(req);
  if (!auth) throw new Problem('Admin authentication required.', 401);
  req.admin = auth.admin;
  req.adminSession = auth.session;
  next();
}

function ownsOrder(order, user) {
  if (!order || !user) return false;
  return order.userId === user.id || normalizeEmail(order.customer?.email) === normalizeEmail(user.email);
}

function sanitizeOutboxRow(row) {
  const { _transientOtp, ...safe } = row;
  return safe;
}

// ===== Health =====
app.get('/api/health', (req, res) => {
  const s = read();
  res.json({
    ok: true,
    products: s.products.length,
    activeProducts: s.products.filter(p => p.active).length,
    smtpConfigured: isEmailConfigured(),
    storage: process.env.MONGO_URI ? 'mongodb' : 'local-json'
  });
});

// ===== Public Storefront APIs =====
app.get('/api/products', (req, res) => {
  const list = read().products.filter(p => p.active);
  res.json(list);
});

app.get('/api/products/:id', (req, res) => {
  const p = read().products.find(x => x.id === req.params.id && x.active);
  if (!p) throw new Problem('Product not found or currently unavailable.', 404);
  res.json(p);
});

app.post('/api/cart/quote', (req, res) => {
  const s = read();
  res.json(quote(s.products, req.body?.items, s.settings));
});

app.post('/api/cart/validate', (req, res) => {
  const s = read();
  res.json(validateCart(s.products, req.body?.items || [], s.settings));
});

// ===== Customer Passwordless Email OTP Auth =====
app.post('/api/auth/otp/request', rateLimit('otp-req', 20, 60_000), async (req, res) => {
  const result = await change(s => requestOtp(s, req.body?.email, Date.now(), req.body?.profile || null));
  // Start delivery without making the OTP request wait on the SMTP server.
  flushMail().catch(e => console.error('OTP mail error:', e.message));
  const outboxEntry = read().outbox.find(row => row.id === result.outboxId);
  const payload = {
    email: result.email,
    expiresAt: result.expiresAt,
    otpMinutes: result.otpMinutes,
    resendCooldown: result.resendCooldown,
    smtpConfigured: isEmailConfigured(),
    outboxId: result.outboxId,
    deliveryStatus: outboxEntry?.status || 'pending'
  };
  // Only expose preview OTP when SMTP is not configured (local evaluation convenience)
  if (!isEmailConfigured() && process.env.ALLOW_DEV_OTP_PREVIEW !== 'false') {
    payload.devOtp = result.otpCode;
  }
  res.json(payload);
});

app.post('/api/auth/otp/status', rateLimit('otp-status', 60, 60_000), (req, res) => {
  const requestId = String(req.body?.requestId || '');
  const entry = read().outbox.find(row => row.id === requestId && row.type === 'otp');
  if (!entry) throw new Problem('OTP delivery request not found. Please request a new code.', 404);
  res.json({
    deliveryStatus: entry.status,
    ...(entry.status === 'failed' ? {
      deliveryError: 'The email server rejected the message. Check the email address or contact the store team.'
    } : {})
  });
});

app.post('/api/auth/otp/verify', rateLimit('otp-ver', 30, 60_000), async (req, res) => {
  const { token, user } = await change(s => verifyOtp(s, req.body?.email, req.body?.otp));
  setCookie(res, USER_COOKIE, token);
  res.json({ token, user });
});

app.get('/api/auth/user/me', (req, res) => {
  const auth = getAuthUser(req);
  if (!auth) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user: auth.user });
});

app.post('/api/auth/user/logout', async (req, res) => {
  const token = readToken(req, USER_COOKIE, USER_HEADER);
  if (token) {
    const auth = findSession(read(), token, 'user');
    if (auth) {
      await change(s => {
        s.sessions = s.sessions.filter(x => x.id !== auth.session.id);
      });
    }
  }
  clearCookie(res, USER_COOKIE);
  res.json({ ok: true });
});

// ===== Authenticated User Dashboard APIs =====
app.get('/api/user/overview', requireUser, (req, res) => {
  const s = read();
  const mine = s.orders.filter(o => ownsOrder(o, req.user) && o.status !== 'Pending review');
  const wishRow = s.wishlists.find(w => w.userId === req.user.id);
  res.json({
    user: req.user,
    metrics: {
      totalSuccessful: mine.filter(o => o.payment === 'success' && o.status !== 'Cancelled').length,
      processing: mine.filter(o => o.status === 'On Process').length,
      shipped: mine.filter(o => o.status === 'Shipped').length,
      delivered: mine.filter(o => o.status === 'Delivered').length,
      cancelled: mine.filter(o => o.status === 'Cancelled').length,
      wishlist: (wishRow?.items || []).length
    },
    recentOrders: mine.slice(0, 6)
  });
});

app.get('/api/user/orders', requireUser, (req, res) => {
  const orders = read().orders.filter(o => ownsOrder(o, req.user) && o.status !== 'Pending review');
  res.json(orders);
});

app.get('/api/user/orders/:id', requireUser, (req, res) => {
  const order = read().orders.find(o => o.id === req.params.id);
  if (!order || !ownsOrder(order, req.user) || order.status === 'Pending review') {
    throw new Problem('Order not found.', 404);
  }
  res.json(order);
});

app.get('/api/user/wishlist', requireUser, (req, res) => {
  const s = read();
  const row = s.wishlists.find(w => w.userId === req.user.id);
  const ids = row?.items || [];
  const items = ids.map(productId => {
    const p = s.products.find(x => x.id === productId);
    if (!p) return { productId, missing: true, active: false, name: 'Removed product', price: 0, mrp: 0, totalStock: 0 };
    return {
      productId: p.id,
      product: p,
      active: !!p.active,
      totalStock: p.variants.reduce((a, v) => a + v.stock, 0)
    };
  });
  res.json({ ids, items });
});

app.post('/api/user/wishlist', requireUser, async (req, res) => {
  const productId = String(req.body?.productId || '').trim();
  if (!productId) throw new Problem('Product ID is required.');
  const result = await change(s => {
    let row = s.wishlists.find(w => w.userId === req.user.id);
    if (!row) {
      row = { id: 'WSH-' + req.user.id, userId: req.user.id, items: [], updatedAt: new Date().toISOString() };
      s.wishlists.push(row);
    }
    const mode = req.body?.action || 'toggle';
    const exists = row.items.includes(productId);
    let added = false;
    if (mode === 'add' && !exists) {
      row.items.unshift(productId);
      added = true;
    } else if (mode === 'remove') {
      row.items = row.items.filter(x => x !== productId);
    } else if (mode === 'toggle') {
      if (exists) row.items = row.items.filter(x => x !== productId);
      else {
        row.items.unshift(productId);
        added = true;
      }
    }
    row.updatedAt = new Date().toISOString();
    return { ids: row.items, added };
  });
  res.json(result);
});

app.delete('/api/user/wishlist/:productId', requireUser, async (req, res) => {
  const result = await change(s => {
    const row = s.wishlists.find(w => w.userId === req.user.id);
    if (row) {
      row.items = row.items.filter(x => x !== req.params.productId);
      row.updatedAt = new Date().toISOString();
    }
    return { ids: row?.items || [] };
  });
  res.json(result);
});

app.get('/api/user/cart', requireUser, (req, res) => {
  const s = read();
  const row = s.carts.find(c => c.userId === req.user.id);
  const items = row?.items || [];
  res.json({ items, validation: items.length ? validateCart(s.products, items, s.settings) : null });
});

app.put('/api/user/cart', requireUser, async (req, res) => {
  const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
  const merge = Boolean(req.body?.merge);
  const saved = await change(s => {
    let row = s.carts.find(c => c.userId === req.user.id);
    if (!row) {
      row = { id: 'CRT-' + req.user.id, userId: req.user.id, items: [], updatedAt: new Date().toISOString() };
      s.carts.push(row);
    }
    const clean = incoming
      .filter(i => i && i.productId && i.colour && i.size && Number.isInteger(i.quantity) && i.quantity > 0)
      .map(i => ({ productId: i.productId, colour: i.colour, size: i.size, quantity: Math.min(100, i.quantity) }));
    if (merge) {
      const map = new Map();
      for (const item of [...row.items, ...clean]) {
        const key = JSON.stringify([item.productId, item.colour, item.size]);
        const prev = map.get(key);
        // A client can retry login sync with an already cached copy of this
        // cart. Treat that as an idempotent merge, not another purchase intent.
        map.set(key, { ...item, quantity: Math.min(100, Math.max(item.quantity, prev?.quantity || 0)) });
      }
      row.items = [...map.values()];
    } else {
      row.items = clean;
    }
    row.updatedAt = new Date().toISOString();
    return row.items;
  });
  res.json({ items: saved });
});

app.get('/api/user/profile', requireUser, (req, res) => {
  res.json(req.user);
});

app.put('/api/user/profile', requireUser, async (req, res) => {
  const b = req.body || {};
  if (b.gst && b.gst.gstin) {
    const gstin = String(b.gst.gstin).trim().toUpperCase();
    if (!GSTIN_REGEX.test(gstin)) throw new Problem('Enter a valid 15-character GSTIN.');
  }
  const updated = await change(s => {
    const u = s.users.find(x => x.id === req.user.id);
    if (!u) throw new Problem('Account not found.', 404);
    if (typeof b.name === 'string') u.name = b.name.trim();
    if (b.age !== undefined) {
      const age = Number(b.age);
      if (!Number.isInteger(age) || age < 1 || age > 120) throw new Problem('Enter a valid age between 1 and 120.', 400);
      u.age = age;
    }
    if (b.gender !== undefined) {
      if (!['Woman', 'Man', 'Non-binary', 'Other', 'Prefer not to say'].includes(b.gender)) {
        throw new Problem('Select an option for gender.', 400);
      }
      u.gender = b.gender;
    }
    if (typeof b.mobile === 'string') u.mobile = b.mobile.trim();
    if (b.shipping !== undefined) u.shipping = b.shipping;
    if (b.billing !== undefined) u.billing = b.billing;
    if (b.gst !== undefined) {
      u.gst = b.gst && b.gst.gstin ? { ...b.gst, gstin: String(b.gst.gstin).trim().toUpperCase() } : null;
    }
    return sanitizeUser(u);
  });
  res.json(updated);
});

// ===== Order Placement (Simulated Payment) =====
app.post('/api/orders', requireUser, async (req, res) => {
  const order = await change(s => makeOrder(s, req.body, req.user));
  flushMail().catch(e => console.error('Order mail error:', e.message));
  res.status(201).json(order);
});

// Invoice PDF download — requires EITHER owning authenticated user OR authenticated admin
app.get('/api/invoices/:id', (req, res) => {
  const userAuth = getAuthUser(req);
  const adminAuth = getAuthAdmin(req);
  if (!userAuth && !adminAuth) {
    throw new Problem('Authentication required to download this invoice.', 401);
  }
  const o = read().orders.find(x => x.id === req.params.id && x.payment === 'success' && x.invoice);
  if (!o) throw new Problem('Invoice not available.', 404);
  if (!adminAuth && !ownsOrder(o, userAuth?.user)) {
    throw new Problem('You do not have permission to access this invoice.', 403);
  }
  streamInvoice(o, res);
});

// ===== Independent Admin Auth =====
app.post('/api/auth/admin/login', rateLimit('admin-login', 20, 60_000), async (req, res) => {
  const { token, admin } = await change(s => loginAdmin(s, req.body?.email, req.body?.password));
  setCookie(res, ADMIN_COOKIE, token);
  res.json({ token, admin });
});

app.get('/api/auth/admin/me', (req, res) => {
  const auth = getAuthAdmin(req);
  if (!auth) return res.status(401).json({ error: 'Not signed in as admin.' });
  res.json({ admin: auth.admin });
});

app.post('/api/auth/admin/logout', async (req, res) => {
  const token = readToken(req, ADMIN_COOKIE, ADMIN_HEADER);
  if (token) {
    const auth = findSession(read(), token, 'admin');
    if (auth) {
      await change(s => {
        s.sessions = s.sessions.filter(x => x.id !== auth.session.id);
      });
    }
  }
  clearCookie(res, ADMIN_COOKIE);
  res.json({ ok: true });
});

// ===== Protected Admin APIs =====
app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const s = read();
  res.json({
    products: s.products,
    orders: s.orders,
    users: s.users.map(sanitizeUser),
    wishlists: s.wishlists,
    settings: s.settings,
    report: salesReport(s.orders),
    outbox: s.outbox.slice(0, 100).map(sanitizeOutboxRow),
    smtpConfigured: isEmailConfigured(),
    storage: process.env.MONGO_URI ? 'mongodb' : 'local-json'
  });
});

app.get('/api/admin/users/:id', requireAdmin, (req, res) => {
  const s = read();
  const u = s.users.find(x => x.id === req.params.id);
  if (!u) throw new Problem('User not found.', 404);
  const orders = s.orders.filter(o => ownsOrder(o, u));
  const wishRow = s.wishlists.find(w => w.userId === u.id);
  const wishlist = (wishRow?.items || [])
    .map(pid => s.products.find(p => p.id === pid))
    .filter(Boolean);
  res.json({ user: sanitizeUser(u), orders, wishlist });
});

function productData(b) {
  const productType = allowedProductType(b.subCategory, b.name) || allowedProductType(b.category, b.name);
  if (
    !String(b.name || '').trim() ||
    !String(b.category || '').trim() ||
    !String(b.description || '').trim() ||
    !Number.isFinite(b.price) ||
    b.price <= 0 ||
    !Number.isFinite(b.mrp) ||
    b.mrp < b.price ||
    !Array.isArray(b.variants) ||
    !b.variants.length
  ) {
    throw new Problem('Complete product details and valid MRP / offer prices.');
  }
  if (!productType) throw new Problem('Choose one of the NOVA clothing types: kurtis, shirts, jeans, T-shirts, baggy pants, formals, leather jackets, Jutti, or sarees.');
  const seen = new Set();
  const variants = [];
  for (const v of b.variants) {
    const colour = String(v.colour || '').trim();
    const size = String(v.size || '').trim();
    const key = JSON.stringify([colour.toLowerCase(), size.toLowerCase()]);
    if (!colour || !size || !Number.isInteger(v.stock) || v.stock < 0 || seen.has(key)) {
      throw new Problem('Variants need unique colour + size combinations with nonnegative integer stock.');
    }
    seen.add(key);
    variants.push({ colour, size, stock: v.stock });
  }
  const gstEnabled = b.gstEnabled === undefined ? Number(b.gst || 0) > 0 : Boolean(b.gstEnabled);
  const gst = gstEnabled ? Number(b.gst) : 0;
  if (gstEnabled && (!Number.isFinite(gst) || gst < 0 || gst > 100)) {
    throw new Problem('Enter a valid GST percentage (0–100).');
  }
  const images = Array.isArray(b.images) && b.images.filter(Boolean).length
    ? b.images.filter(Boolean)
    : [b.image || '/images/hero.png'];
  return {
    name: String(b.name).trim(),
    description: String(b.description).trim(),
    category: productType,
    subCategory: productType,
    price: Math.round(b.price * 100) / 100,
    mrp: Math.round(b.mrp * 100) / 100,
    variants,
    active: Boolean(b.active),
    featured: Boolean(b.featured),
    gstEnabled,
    gst,
    image: b.image || images[0] || '/images/hero.png',
    images,
    material: String(b.material || 'Textile').trim()
  };
}

app.post('/api/admin/products', requireAdmin, async (req, res) => {
  const created = await change(s => {
    const p = { ...productData(req.body), id: 'NOVA-' + randomUUID().slice(0, 6).toUpperCase(), createdAt: new Date().toISOString() };
    s.products.unshift(p);
    return p;
  });
  res.status(201).json(created);
});

app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const updated = await change(s => {
    const p = s.products.find(x => x.id === req.params.id);
    if (!p) throw new Problem('Product not found.', 404);
    Object.assign(p, productData(req.body));
    return p;
  });
  res.json(updated);
});

app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const result = await change(s => {
    const p = s.products.find(x => x.id === req.params.id);
    if (!p) throw new Problem('Product not found.', 404);
    const usedInOrder = s.orders.some(o => o.lines.some(l => l.productId === p.id));
    if (usedInOrder) {
      p.active = false;
      return { deactivated: true, id: p.id };
    }
    s.products = s.products.filter(x => x.id !== p.id);
    return { deleted: true, id: p.id };
  });
  res.json(result);
});

app.post('/api/admin/orders/:id/:action', requireAdmin, async (req, res) => {
  const updated = await change(s => updateOrder(s, req.params.id, req.params.action, req.body, req.admin.email));
  flushMail().catch(e => console.error('Order update mail error:', e.message));
  res.json(updated);
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const saved = await change(s => {
    const b = req.body || {};
    for (const k of ['maxOtpAttempts', 'lockoutMinutes', 'otpMinutes', 'deliveryDuration']) {
      if (!Number.isInteger(b[k]) || b[k] < 1 || b[k] > 100000) {
        throw new Problem(`Enter a positive whole number for ${k}.`);
      }
    }
    if (!Object.hasOwn(units, b.deliveryUnit)) throw new Problem('Invalid delivery time unit.');
    if (!Number.isFinite(b.shipping) || b.shipping < 0) throw new Problem('Shipping charge cannot be negative.');
    s.settings = {
      maxOtpAttempts: b.maxOtpAttempts,
      lockoutMinutes: b.lockoutMinutes,
      otpMinutes: b.otpMinutes,
      deliveryDuration: b.deliveryDuration,
      deliveryUnit: b.deliveryUnit,
      shipping: Math.round(b.shipping * 100) / 100
    };
    return s.settings;
  });
  res.json(saved);
});

app.put('/api/admin/users/:id', requireAdmin, async (req, res) => {
  const updated = await change(s => {
    const u = s.users.find(x => x.id === req.params.id);
    if (!u) throw new Problem('User not found.', 404);
    u.active = Boolean(req.body?.active);
    if (!u.active) {
      // Immediately revoke active sessions for deactivated user
      s.sessions = s.sessions.filter(ses => !(ses.role === 'user' && ses.subjectId === u.id));
    }
    return sanitizeUser(u);
  });
  res.json(updated);
});

app.get('/api/admin/outbox', requireAdmin, (req, res) => {
  res.json(read().outbox.slice(0, 200).map(sanitizeOutboxRow));
});

// Serve built frontend whenever dist/index.html exists
const distDir = path.resolve('dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('/{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Express 5 error handler
app.use((err, req, res, next) => {
  if (err?.status) {
    return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  console.error(err);
  res.status(500).json({ error: 'Unable to complete the request.' });
});

// Persistent background scheduler for automatic delivery & email outbox
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const s = read();
    if (s.orders.some(o => o.status === 'Shipped' && o.deliverAt && Date.parse(o.deliverAt) <= Date.now())) {
      await change(st => deliverDue(st));
    }
    // Prune expired sessions periodically
    if (s.sessions.some(ses => Date.parse(ses.expiresAt) <= Date.now())) {
      await change(st => {
        st.sessions = st.sessions.filter(ses => Date.parse(ses.expiresAt) > Date.now());
      });
    }
    if (s.otps.some(otp => otp.pendingProfile && (!otp.expiresAt || Date.parse(otp.expiresAt) <= Date.now()))) {
      await change(st => {
        for (const otp of st.otps) {
          if (otp.pendingProfile && (!otp.expiresAt || Date.parse(otp.expiresAt) <= Date.now())) delete otp.pendingProfile;
        }
      });
    }
    await flushMail();
  } catch (e) {
    console.error('Background job:', e.message);
  } finally {
    busy = false;
  }
}

const timer = setInterval(tick, 1000);
timer.unref();
tick();

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, process.env.HOST || '0.0.0.0', () => {
  console.log(`NOVA API listening on http://127.0.0.1:${port}`);
  console.log(`Catalog: ${read().products.length} products | Storage: ${process.env.MONGO_URI ? 'MongoDB' : 'data/demo-store.json'}`);
  console.log(`Admin login: ${read().admins[0]?.email} (configure ADMIN_LOGIN_EMAIL / ADMIN_LOGIN_PASSWORD in .env)`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    clearInterval(timer);
    server.close(async () => {
      await close();
      process.exit(0);
    });
  });
}
