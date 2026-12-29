import { randomUUID } from 'node:crypto';
import { hashSecret, safeEqualHex, generateOtp, generateToken, verifyPassword, SESSION_TTL_MS } from './security.js';

export const units = { seconds: 1000, minutes: 60000, hours: 3600000, days: 86400000 };
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

export class Problem extends Error {
  constructor(message, status = 400, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function productGstRate(product) {
  if (product?.gstEnabled === false) return 0;
  const g = Number(product?.gst || 0);
  return Number.isFinite(g) && g > 0 ? g : 0;
}

export function mergeItems(items) {
  if (!Array.isArray(items)) return [];
  const merged = new Map();
  for (const item of items) {
    if (!item || !item.productId || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
      throw new Problem('Invalid quantity in cart item.');
    }
    const key = JSON.stringify([item.productId, item.colour, item.size]);
    const old = merged.get(key);
    merged.set(key, {
      productId: item.productId,
      colour: item.colour,
      size: item.size,
      quantity: Math.min(100, item.quantity + (old?.quantity || 0))
    });
  }
  return [...merged.values()];
}

export function validateCart(products, items, settings) {
  const merged = mergeItems(items || []);
  const issues = [];
  const lines = [];
  let subtotal = 0;
  let tax = 0;

  for (const item of merged) {
    const p = products.find(x => x.id === item.productId);
    if (!p || !p.active) {
      issues.push({
        productId: item.productId,
        colour: item.colour,
        size: item.size,
        reason: 'inactive',
        available: 0,
        message: `${p?.name || 'Product'} is no longer available.`
      });
      lines.push({
        productId: item.productId,
        name: p?.name || 'Unavailable product',
        image: p?.image || '/images/hero.png',
        colour: item.colour,
        size: item.size,
        quantity: item.quantity,
        mrp: p?.mrp || 0,
        price: p?.price || 0,
        gst: 0,
        tax: 0,
        lineTotal: 0,
        available: 0,
        issue: 'Product is no longer available.'
      });
      continue;
    }
    const v = p.variants.find(x => x.colour === item.colour && x.size === item.size);
    const available = v?.stock || 0;
    const gst = productGstRate(p);
    const lineTotal = Math.round(p.price * item.quantity * 100) / 100;
    const lineTax = Math.round(lineTotal * gst) / 100;
    let issue = null;
    if (!v || available === 0) {
      issue = `${p.name} (${item.colour} / ${item.size}) is out of stock.`;
      issues.push({ productId: p.id, colour: item.colour, size: item.size, reason: 'out_of_stock', available: 0, message: issue });
    } else if (available < item.quantity) {
      issue = `Only ${available} left for ${p.name} (${item.colour} / ${item.size}).`;
      issues.push({ productId: p.id, colour: item.colour, size: item.size, reason: 'insufficient_stock', available, message: issue });
    }
    subtotal += lineTotal;
    tax += lineTax;
    lines.push({
      productId: p.id,
      name: p.name,
      image: p.image,
      colour: item.colour,
      size: item.size,
      quantity: item.quantity,
      mrp: p.mrp,
      price: p.price,
      gst,
      tax: lineTax,
      lineTotal,
      available,
      issue
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;
  tax = Math.round(tax * 100) / 100;
  const shipping = lines.length ? Number(settings?.shipping) || 0 : 0;
  const total = Math.round((subtotal + tax + shipping) * 100) / 100;
  return { valid: issues.length === 0 && lines.length > 0, lines, issues, subtotal, tax, shipping, total };
}

export function quote(products, items, settings) {
  if (!Array.isArray(items) || !items.length) throw new Problem('Your cart is empty.');
  const result = validateCart(products, items, settings);
  if (!result.valid) {
    const first = result.issues[0];
    throw new Problem(first?.message || 'Some items are out of stock or have insufficient stock.', 409, { issues: result.issues });
  }
  return {
    lines: result.lines.map(({ issue, ...rest }) => rest),
    subtotal: result.subtotal,
    tax: result.tax,
    shipping: result.shipping,
    total: result.total
  };
}

export function deduct(products, lines) {
  for (const l of lines) {
    const p = products.find(x => x.id === l.productId && x.active);
    const v = p?.variants.find(x => x.colour === l.colour && x.size === l.size);
    if (!v || v.stock < l.quantity) {
      throw new Problem(`Stock changed for ${l.name || 'a product'} (${l.colour} / ${l.size}). Please review your cart.`, 409);
    }
  }
  for (const l of lines) {
    products.find(x => x.id === l.productId).variants.find(x => x.colour === l.colour && x.size === l.size).stock -= l.quantity;
  }
}

export function restoreStock(products, lines) {
  for (const l of lines) {
    const p = products.find(x => x.id === l.productId);
    const v = p?.variants.find(x => x.colour === l.colour && x.size === l.size);
    if (v) v.stock += l.quantity;
  }
}

export function makeOrder(state, body, authUser = null) {
  const existing = state.orders.find(o => o.requestId === body.requestId);
  if (existing) return existing;
  if (typeof body.requestId !== 'string' || !body.requestId) throw new Problem('Order reference is required.');
  if (!['success', 'failed'].includes(body.payment)) throw new Problem('Choose a payment simulation.');

  const c = body.customer || {};
  for (const key of ['name', 'email', 'mobile']) {
    if (!String(c[key] || '').trim()) throw new Problem('Complete customer details.');
  }
  const email = normalizeEmail(c.email);
  if (!EMAIL_REGEX.test(email)) throw new Problem('Enter a valid email address.');
  const mobile = String(c.mobile).trim();
  if (!/^[+\d\s\-()]{7,18}$/.test(mobile)) throw new Problem('Enter a valid mobile number.');

  for (const address of [c.shipping, c.billing]) {
    for (const key of ['line', 'city', 'state', 'country', 'pin']) {
      if (!String(address?.[key] || '').trim()) throw new Problem('Complete both shipping and billing addresses.');
    }
  }

  let gstDetails = null;
  if (c.gst) {
    const gstin = String(c.gst.gstin || '').trim().toUpperCase();
    if (!String(c.gst.name || '').trim() || !String(c.gst.address || '').trim() || !String(c.gst.state || '').trim() || !GSTIN_REGEX.test(gstin)) {
      throw new Problem('Enter complete GST details and a valid 15-character GSTIN.');
    }
    gstDetails = {
      name: String(c.gst.name).trim(),
      gstin,
      address: String(c.gst.address).trim(),
      state: String(c.gst.state).trim()
    };
  }

  const q = quote(state.products, body.items, state.settings);
  if (body.payment === 'success') deduct(state.products, q.lines);

  const now = new Date().toISOString();
  const users = state.users || (state.users = []);
  let user = authUser ? users.find(u => u.id === authUser.id) : users.find(u => normalizeEmail(u.email) === email);
  if (!user) {
    user = {
      id: 'USR-' + randomUUID().slice(0, 8).toUpperCase(),
      email,
      name: String(c.name).trim(),
      mobile,
      shipping: c.shipping,
      billing: c.billing,
      gst: gstDetails,
      active: true,
      createdAt: now
    };
    users.push(user);
  } else {
    Object.assign(user, {
      name: String(c.name).trim(),
      mobile,
      shipping: c.shipping,
      billing: c.billing,
      gst: gstDetails || user.gst || null
    });
  }

  const order = {
    id: 'NOVA-' + randomUUID().slice(0, 8).toUpperCase(),
    requestId: body.requestId,
    userId: user.id,
    customer: {
      name: String(c.name).trim(),
      email,
      mobile,
      shipping: c.shipping,
      billing: c.billing,
      gst: gstDetails
    },
    ...q,
    payment: body.payment,
    status: body.payment === 'success' ? 'On Process' : 'Pending review',
    createdAt: now,
    invoice: body.payment === 'success' ? 'INV-' + randomUUID().slice(0, 8).toUpperCase() : null,
    history: [
      {
        status: body.payment === 'success' ? 'On Process' : 'Payment failed',
        actor: 'customer',
        note: body.payment === 'success' ? 'Order placed with simulated payment success.' : 'Order placed with simulated payment failure. Awaiting admin review.',
        at: now
      }
    ]
  };
  state.orders.unshift(order);

  // Clear authenticated user's persisted cart after successful order
  if (body.payment === 'success' && state.carts) {
    const cartRow = state.carts.find(x => x.userId === user.id);
    if (cartRow) {
      cartRow.items = [];
      cartRow.updatedAt = now;
    }
  }

  notify(state, order, body.payment === 'success' ? 'Order confirmed' : 'Payment failed', true);
  return order;
}

export function notify(state, order, event, admin = false) {
  state.outbox.unshift({
    id: randomUUID(),
    type: 'order',
    orderId: order.id,
    to: order.customer.email,
    event,
    admin,
    status: 'pending',
    lastError: null,
    createdAt: new Date().toISOString(),
    sentAt: null,
    attempts: 0
  });
}

export function notifyOtp(state, email, otpCode, otpMinutes) {
  const entry = {
    id: randomUUID(),
    type: 'otp',
    orderId: null,
    to: email,
    event: 'OTP login verification',
    admin: false,
    otpMinutes,
    // Plain OTP stored ONLY transiently for the email sender; cleared once delivered/previewed
    _transientOtp: otpCode,
    status: 'pending',
    lastError: null,
    createdAt: new Date().toISOString(),
    sentAt: null,
    attempts: 0
  };
  state.outbox.unshift(entry);
  return entry;
}

export function updateOrder(state, id, action, details = {}, actor = 'admin') {
  const o = state.orders.find(x => x.id === id);
  if (!o) throw new Problem('Order not found.', 404);
  const now = new Date().toISOString();
  let note = '';

  if (action === 'approve' && o.payment === 'failed' && o.status === 'Pending review') {
    quote(state.products, o.lines, state.settings);
    deduct(state.products, o.lines);
    o.payment = 'success';
    o.status = 'On Process';
    o.invoice = 'INV-' + randomUUID().slice(0, 8).toUpperCase();
    note = 'Failed order approved as successful payment. Stock deducted and invoice generated.';
    notify(state, o, 'Payment approved');
  } else if (action === 'cancel' && (o.status === 'Pending review' || o.status === 'On Process')) {
    if (o.status === 'On Process' && o.payment === 'success') {
      restoreStock(state.products, o.lines);
      o.invoice = null;
      note = 'Order cancelled from processing. Stock restored.';
    } else {
      note = 'Failed order marked as cancelled. No stock deducted.';
    }
    o.status = 'Cancelled';
    notify(state, o, 'Order cancelled');
  } else if (action === 'ship' && o.status === 'On Process' && o.payment === 'success') {
    let url;
    try {
      url = new URL(details.link);
    } catch {
      throw new Problem('Enter a valid tracking URL (including https://).');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !String(details.trackingId || '').trim()) {
      throw new Problem('Tracking ID and valid tracking URL are required.');
    }
    o.status = 'Shipped';
    o.tracking = { id: String(details.trackingId).trim(), link: url.href };
    o.shippedAt = now;
    o.deliverAt = new Date(Date.now() + state.settings.deliveryDuration * units[state.settings.deliveryUnit]).toISOString();
    note = `Marked shipped (${o.tracking.id}). Auto-delivery scheduled in ${state.settings.deliveryDuration} ${state.settings.deliveryUnit}.`;
    notify(state, o, 'Order shipped');
  } else {
    throw new Problem('This action is no longer available for the current order status.', 409);
  }

  o.history.push({ status: o.status, action, actor, note, at: now });
  return o;
}

export function deliverDue(state, now = Date.now()) {
  let count = 0;
  for (const o of state.orders) {
    if (o.status === 'Shipped' && o.deliverAt && Date.parse(o.deliverAt) <= now) {
      o.status = 'Delivered';
      o.deliveredAt = new Date(now).toISOString();
      o.history.push({
        status: 'Delivered',
        action: 'auto-deliver',
        actor: 'system-scheduler',
        note: 'Automatically marked delivered after configured duration.',
        at: o.deliveredAt
      });
      notify(state, o, 'Order delivered');
      count++;
    }
  }
  return count;
}

export function salesReport(orders) {
  const successful = orders.filter(o => o.payment === 'success' && o.status !== 'Cancelled');
  const byProduct = {};
  const productQty = {};
  const byDate = {};
  const byMonth = {};
  for (const o of successful) {
    const day = o.createdAt.slice(0, 10);
    const month = day.slice(0, 7);
    byDate[day] = Math.round(((byDate[day] || 0) + o.total) * 100) / 100;
    byMonth[month] = Math.round(((byMonth[month] || 0) + o.total) * 100) / 100;
    for (const l of o.lines) {
      byProduct[l.name] = Math.round(((byProduct[l.name] || 0) + l.price * l.quantity) * 100) / 100;
      productQty[l.name] = (productQty[l.name] || 0) + l.quantity;
    }
  }
  const topProducts = Object.entries(byProduct)
    .map(([name, revenue]) => ({ name, revenue, qty: productQty[name] || 0 }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    total: Math.round(successful.reduce((a, o) => a + o.total, 0) * 100) / 100,
    successful: successful.length,
    failed: orders.filter(o => o.payment === 'failed').length,
    cancelled: orders.filter(o => o.status === 'Cancelled').length,
    onProcess: orders.filter(o => o.status === 'On Process').length,
    shipped: orders.filter(o => o.status === 'Shipped').length,
    delivered: orders.filter(o => o.status === 'Delivered').length,
    byProduct,
    byDate,
    byMonth,
    topProducts
  };
}

// ===== Passwordless Customer OTP Authentication =====
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_REQUESTS_PER_WINDOW = 6;

export function requestOtp(state, rawEmail, now = Date.now(), registrationProfile = null) {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_REGEX.test(email)) throw new Problem('Enter a valid email address.', 400);

  const existingUser = state.users.find(u => normalizeEmail(u.email) === email);
  let pendingProfile = null;
  if (existingUser && !existingUser.active) {
    throw new Problem('This account has been deactivated. Please contact support.', 403);
  }
  if (registrationProfile && existingUser) {
    throw new Problem('An account already exists for this email. Please sign in instead.', 409);
  }
  if (!existingUser && registrationProfile) {
    const name = String(registrationProfile.name || '').trim();
    const age = Number(registrationProfile.age);
    const gender = String(registrationProfile.gender || '').trim();
    if (name.length < 2 || name.length > 100) throw new Problem('Enter your name (2–100 characters).', 400);
    if (!Number.isInteger(age) || age < 1 || age > 120) throw new Problem('Enter a valid age between 1 and 120.', 400);
    if (!['Woman', 'Man', 'Non-binary', 'Other', 'Prefer not to say'].includes(gender)) {
      throw new Problem('Select an option for gender.', 400);
    }
    pendingProfile = { name, age, gender };
  }
  if (!existingUser && !registrationProfile) {
    throw new Problem('No account found for this email. Create an account first.', 404);
  }

  let rec = state.otps.find(r => r.email === email);
  if (rec && rec.lockedUntil && Date.parse(rec.lockedUntil) > now) {
    const mins = Math.ceil((Date.parse(rec.lockedUntil) - now) / 60000);
    throw new Problem(`Too many invalid attempts. Account locked for ${mins} minute${mins === 1 ? '' : 's'}.`, 429, {
      lockedUntil: rec.lockedUntil
    });
  }

  if (rec && rec.lastSentAt && now - Date.parse(rec.lastSentAt) < OTP_RESEND_COOLDOWN_MS) {
    const secs = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - Date.parse(rec.lastSentAt))) / 1000);
    throw new Problem(`Please wait ${secs}s before requesting another OTP.`, 429, { retryAfter: secs });
  }

  const recentRequests = (rec?.requests || []).filter(ts => now - Date.parse(ts) < OTP_WINDOW_MS);
  if (recentRequests.length >= OTP_MAX_REQUESTS_PER_WINDOW) {
    throw new Problem('Too many OTP requests. Please try again in a few minutes.', 429);
  }

  const otpCode = generateOtp();
  const otpMinutes = Number(state.settings.otpMinutes) || 5;
  const expiresAt = new Date(now + otpMinutes * 60000).toISOString();
  const nowIso = new Date(now).toISOString();

  if (!rec) {
    rec = { id: 'OTP-' + randomUUID().slice(0, 8), email };
    state.otps.push(rec);
  }
  rec.codeHash = hashSecret(`${email}:${otpCode}`);
  rec.expiresAt = expiresAt;
  rec.attempts = 0;
  rec.lockedUntil = null;
  rec.usedAt = null;
  rec.lastSentAt = nowIso;
  rec.requests = [...recentRequests, nowIso];
  rec.pendingProfile = pendingProfile;

  const outboxEntry = notifyOtp(state, email, otpCode, otpMinutes);

  return {
    email,
    expiresAt,
    otpMinutes,
    resendCooldown: OTP_RESEND_COOLDOWN_MS / 1000,
    outboxId: outboxEntry.id,
    otpCode
  };
}

export function verifyOtp(state, rawEmail, rawCode, now = Date.now()) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode || '').trim();
  if (!EMAIL_REGEX.test(email)) throw new Problem('Enter a valid email address.', 400);
  if (!/^\d{6}$/.test(code)) throw new Problem('Enter the 6-digit OTP code.', 400);

  const existingUser = state.users.find(u => normalizeEmail(u.email) === email);
  if (existingUser && !existingUser.active) {
    throw new Problem('This account has been deactivated. Please contact support.', 403);
  }

  const rec = state.otps.find(r => r.email === email);
  if (!rec) throw new Problem('No active OTP found for this email. Please request a new OTP.', 400);

  if (rec.lockedUntil && Date.parse(rec.lockedUntil) > now) {
    const mins = Math.ceil((Date.parse(rec.lockedUntil) - now) / 60000);
    throw new Problem(`Login temporarily locked. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, 429, {
      lockedUntil: rec.lockedUntil
    });
  }

  if (rec.usedAt || !rec.codeHash) {
    throw new Problem('This OTP has already been used. Please request a new OTP.', 400);
  }
  if (!rec.expiresAt || Date.parse(rec.expiresAt) <= now) {
    throw new Problem('This OTP has expired. Please request a new OTP.', 400);
  }
  const registeredUser = state.users.find(u => normalizeEmail(u.email) === email);
  if (!registeredUser && !rec.pendingProfile) {
    throw new Problem('No account found for this email. Create an account first.', 404);
  }

  const candidateHash = hashSecret(`${email}:${code}`);
  if (!safeEqualHex(candidateHash, rec.codeHash)) {
    const maxAttempts = Number(state.settings.maxOtpAttempts) || 3;
    const lockoutMinutes = Number(state.settings.lockoutMinutes) || 10;
    rec.attempts = (rec.attempts || 0) + 1;
    if (rec.attempts >= maxAttempts) {
      rec.lockedUntil = new Date(now + lockoutMinutes * 60000).toISOString();
      rec.codeHash = null;
      throw new Problem(
        `Maximum invalid OTP attempts (${maxAttempts}) reached. Login locked for ${lockoutMinutes} minutes.`,
        429,
        { lockedUntil: rec.lockedUntil, attemptsRemaining: 0 }
      );
    }
    const remaining = maxAttempts - rec.attempts;
    throw new Problem(
      `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before lockout.`,
      401,
      { attemptsRemaining: remaining }
    );
  }

  // Single-use invalidation
  rec.usedAt = new Date(now).toISOString();
  rec.codeHash = null;
  rec.attempts = 0;
  rec.lockedUntil = null;

  let user = state.users.find(u => normalizeEmail(u.email) === email);
  if (!user) {
    user = {
      id: 'USR-' + randomUUID().slice(0, 8).toUpperCase(),
      email,
      name: rec.pendingProfile.name,
      age: rec.pendingProfile.age,
      gender: rec.pendingProfile.gender,
      mobile: '',
      shipping: null,
      billing: null,
      gst: null,
      active: true,
      createdAt: new Date(now).toISOString()
    };
    state.users.push(user);
  }
  delete rec.pendingProfile;
  user.lastLoginAt = new Date(now).toISOString();

  const token = generateToken();
  state.sessions.push({
    id: 'SES-' + randomUUID().slice(0, 8),
    tokenHash: hashSecret(token),
    role: 'user',
    subjectId: user.id,
    email: user.email,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString()
  });

  return { token, user: sanitizeUser(user) };
}

export function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name || '',
    age: u.age ?? null,
    gender: u.gender || '',
    email: u.email,
    mobile: u.mobile || '',
    shipping: u.shipping || null,
    billing: u.billing || null,
    gst: u.gst || null,
    active: u.active !== false,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null
  };
}

// ===== Independent Admin Authentication =====
export function loginAdmin(state, rawEmail, password, now = Date.now()) {
  const email = normalizeEmail(rawEmail);
  const admin = state.admins.find(a => normalizeEmail(a.email) === email && a.active !== false);
  if (!admin || !verifyPassword(String(password || ''), admin.passwordHash)) {
    throw new Problem('Invalid admin email or password.', 401);
  }
  admin.lastLoginAt = new Date(now).toISOString();
  const token = generateToken();
  state.sessions.push({
    id: 'ADM-' + randomUUID().slice(0, 8),
    tokenHash: hashSecret(token),
    role: 'admin',
    subjectId: admin.id,
    email: admin.email,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString()
  });
  return {
    token,
    admin: { id: admin.id, name: admin.name, email: admin.email, role: 'admin' }
  };
}

export function findSession(state, rawToken, expectedRole, now = Date.now()) {
  if (!rawToken) return null;
  const h = hashSecret(rawToken);
  const ses = state.sessions.find(s => s.role === expectedRole && safeEqualHex(s.tokenHash, h));
  if (!ses) return null;
  if (Date.parse(ses.expiresAt) <= now) return null;
  if (expectedRole === 'user') {
    const user = state.users.find(u => u.id === ses.subjectId);
    if (!user || !user.active) return null;
    return { session: ses, user: sanitizeUser(user) };
  }
  const admin = state.admins.find(a => a.id === ses.subjectId);
  if (!admin || admin.active === false) return null;
  return { session: ses, admin: { id: admin.id, name: admin.name, email: admin.email, role: 'admin' } };
}
