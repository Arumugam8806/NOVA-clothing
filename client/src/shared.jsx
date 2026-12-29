import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, AlertTriangle, RefreshCw } from 'lucide-react';

export const AppContext = createContext(null);
export const useShop = () => useContext(AppContext);

export const USER_TOKEN_KEY = 'nova_user_token';
export const ADMIN_TOKEN_KEY = 'nova_admin_token';
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export const money = n => '₹ ' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const discountPct = p => (p && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0);
export const totalStock = p => (p?.variants || []).reduce((a, v) => a + (Number(v.stock) || 0), 0);
export const formatDate = iso => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const formatDateTime = iso =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';

export const COLOUR_HEX = {
  Black: '#18181b',
  Charcoal: '#3f3f46',
  White: '#f8fafc',
  'Off White': '#f3efe6',
  Cream: '#f3e8cf',
  'Warm Cream': '#efe2c2',
  Beige: '#d6c6aa',
  Sand: '#ccb996',
  Khaki: '#a89f72',
  Olive: '#5c6b29',
  'Deep Olive': '#2c3514',
  Green: '#2f6f44',
  Teal: '#0f766e',
  Blue: '#2563eb',
  'Navy Blue': '#1e3a5f',
  Grey: '#71717a',
  'Grey Melange': '#9ca3af',
  Yellow: '#eab308',
  Orange: '#f97316',
  Magenta: '#d946ef',
  Tan: '#b9895a',
  Burgundy: '#800020',
  Rust: '#b7410e',
  'Sea Green': '#2e8b57',
  'Lime Green': '#84cc16',
  Rose: '#e11d48',
  'Turquoise Blue': '#06b6d4',
  Steel: '#64748b',
  'Light Grey': '#d1d5db',
  'Light Blue': '#60a5fa',
  'Dark Blue': '#1d4ed8',
  Silver: '#cbd5e1',
  Brown: '#6b4226',
  'Coffee Brown': '#4a2c1d',
  Bronze: '#8c6239',
  Copper: '#b87333',
  Gold: '#eab308',
  Saffron: '#e59a1a',
  Red: '#b91c1c',
  Maroon: '#7f1d1d',
  Pink: '#ec4899',
  Peach: '#f4a28c',
  Purple: '#7e22ce',
  Lavender: '#a78bfa',
  Skin: '#dfc1a7',
  Multi: 'linear-gradient(135deg,#2563eb,#ec4899,#eab308)'
};

export function swatchStyle(colour) {
  const val = COLOUR_HEX[colour] || '#94a3b8';
  return val.startsWith('linear-gradient') ? { background: val } : { backgroundColor: val };
}

async function request(url, options = {}, tokenKey = null, headerName = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (tokenKey && headerName) {
    try {
      const tok = localStorage.getItem(tokenKey);
      if (tok) headers[headerName] = tok;
    } catch {}
  }
  const r = await fetch(`${API_BASE_URL}/api${url}`, { ...options, headers, credentials: 'include' });
  let data = {};
  try {
    data = await r.json();
  } catch {}
  if (!r.ok) {
    const err = new Error(data.error || `Request failed (${r.status}).`);
    err.status = r.status;
    err.details = data.details || null;
    throw err;
  }
  return data;
}

export const api = (url, options = {}) => request(url, options, USER_TOKEN_KEY, 'X-User-Token');
export const send = (url, method, body) => api(url, { method, body: JSON.stringify(body) });

export const adminApi = (url, options = {}) => request(url, options, ADMIN_TOKEN_KEY, 'X-Admin-Token');
export const adminSend = (url, method, body) => adminApi(url, { method, body: JSON.stringify(body) });

export function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue];
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error('UI ErrorBoundary caught:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <main className="error-fallback">
          <div className="error-card">
            <AlertTriangle size={34} />
            <h1>Something went wrong</h1>
            <p>{this.state.error?.message || 'An unexpected rendering error occurred.'}</p>
            <div className="choices">
              <button className="primary" onClick={() => this.setState({ hasError: false, error: null })}>
                <RefreshCw size={15} /> Try again
              </button>
              <a className="secondary" href="/">
                Back to home
              </a>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

export function Modal({ title, children, onClose, drawer = false, wide = false, theme = 'light' }) {
  useEffect(() => {
    const fn = e => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', fn);
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', fn);
      document.body.style.overflow = old;
    };
  }, [onClose]);
  const cls = drawer
    ? 'drawer'
    : theme === 'admin'
      ? `adm-dialog${wide ? ' adm-dialog-wide' : ''}`
      : `dialog${wide ? ' dialog-wide' : ''}`;
  return (
    <div className={theme === 'admin' ? 'adm-overlay' : 'overlay'} onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-label={title} className={cls} onMouseDown={e => e.stopPropagation()}>
        <div className={theme === 'admin' ? 'adm-modal-head' : 'modal-head'}>
          <span className={theme === 'admin' ? 'adm-eyebrow' : 'eyebrow'}>{title}</span>
          <button className={theme === 'admin' ? 'adm-icon-btn' : 'icon'} aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function Brand({ to = '/', light = false }) {
  return (
    <Link to={to} className={`brand ${light ? 'brand-light' : ''}`} aria-label="NOVA Clothings home">
      <span>NOVA</span>
      <small>CLOTHINGS</small>
    </Link>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <span className="eyebrow">NOVA archive</span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Price({ product }) {
  const pct = discountPct(product);
  return (
    <span className="price">
      <strong>{money(product?.price)}</strong>
      {product?.mrp > product?.price && (
        <>
          <del>{money(product.mrp)}</del>
          <span className="price-off">{pct}% off</span>
        </>
      )}
    </span>
  );
}

export function Discount({ product }) {
  const pct = discountPct(product);
  return pct > 0 ? <span className="tag">{pct}% OFF</span> : null;
}

export function StockBadge({ stock }) {
  if (stock <= 0) return <span className="stock-pill out">Out of stock</span>;
  if (stock <= 5) return <span className="stock-pill low">Only {stock} left</span>;
  return <span className="stock-pill in">In stock</span>;
}

export function ColourSwatches({ colours = [], max = 4 }) {
  const uniq = [...new Set(colours)];
  const shown = uniq.slice(0, max);
  const extra = uniq.length - shown.length;
  return (
    <div className="swatch-row" aria-label={`Colours: ${uniq.join(', ')}`}>
      {shown.map(c => (
        <span key={c} className="swatch-dot" title={c} style={swatchStyle(c)} />
      ))}
      {extra > 0 && <span className="swatch-more">+{extra}</span>}
    </div>
  );
}

export function StatusPill({ value }) {
  const v = String(value || '').toLowerCase();
  let tone = 'neutral';
  if (['success', 'delivered', 'active', 'sent'].includes(v)) tone = 'emerald';
  else if (['shipped', 'on process', 'preview'].includes(v)) tone = 'blue';
  else if (['pending review', 'pending', 'low'].includes(v)) tone = 'amber';
  else if (['failed', 'cancelled', 'inactive', 'out'].includes(v)) tone = 'rose';
  return <span className={`status-pill status-${tone}`}>{value}</span>;
}

export function Tilt({ children, className = '' }) {
  function move(e) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty('--rx', -y * 7 + 'deg');
    e.currentTarget.style.setProperty('--ry', x * 7 + 'deg');
  }
  function reset(e) {
    e.currentTarget.style.setProperty('--rx', '0deg');
    e.currentTarget.style.setProperty('--ry', '0deg');
  }
  return (
    <div className={'tilt ' + className} onPointerMove={move} onPointerLeave={reset}>
      {children}
    </div>
  );
}
