import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';

export const USER_COOKIE = 'nova_user_session';
export const ADMIN_COOKIE = 'nova_admin_session';
export const USER_HEADER = 'x-user-token';
export const ADMIN_HEADER = 'x-admin-token';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashSecret(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = scryptSync(String(password), salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function generateOtp() {
  return String(randomInt(100000, 1000000));
}

export function generateToken() {
  return randomBytes(32).toString('hex');
}

export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function readToken(req, cookieName, headerName) {
  const headerVal = req.headers?.[headerName];
  if (typeof headerVal === 'string' && headerVal.trim()) return headerVal.trim();
  const cookies = parseCookies(req);
  return cookies[cookieName] || '';
}

export function setCookie(res, name, value, maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000)) {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = process.env.COOKIE_SECURE === 'true' || (isProd && process.env.COOKIE_SECURE !== 'false') ? '; Secure' : '';
  const cookie = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  const prev = res.getHeader('Set-Cookie');
  if (!prev) res.setHeader('Set-Cookie', [cookie]);
  else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookie]);
  else res.setHeader('Set-Cookie', [String(prev), cookie]);
}

export function clearCookie(res, name) {
  setCookie(res, name, '', 0);
}
