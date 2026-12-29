import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Users,
  BarChart3,
  Settings,
  Bell,
  LogOut,
  Plus,
  Trash2,
  FileDown,
  Lock,
  ExternalLink,
  RefreshCw,
  ArrowLeft,
  Grid2x2
} from 'lucide-react';
import {
  adminApi,
  adminSend,
  API_BASE_URL,
  money,
  totalStock,
  formatDate,
  formatDateTime,
  StatusPill,
  Modal,
  Brand,
  ADMIN_TOKEN_KEY
} from './shared';

function downloadAdminInvoice(orderId, onError) {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  fetch(`${API_BASE_URL}/api/invoices/${orderId}`, {
    credentials: 'include',
    headers: token ? { 'X-Admin-Token': token } : {}
  })
    .then(async r => {
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || 'Could not download invoice.');
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NOVA-Invoice-${orderId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    })
    .catch(e => onError(e.message));
}

function BarChart({ title, entries, formatVal = v => money(v) }) {
  const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
  return (
    <div className="adm-card">
      <h2>{title}</h2>
      {!entries.length ? (
        <p style={{ color: '#64748b', fontSize: 13 }}>No successful sales recorded yet.</p>
      ) : (
        <div className="bar-chart">
          {entries.map(([label, val]) => (
            <div className="bar-row" key={label}>
              <div className="bar-label" title={label}>{label}</div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${Math.max(2, (Number(val) / max) * 100)}%` }} />
              </div>
              <div className="bar-val">{formatVal(val)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminLogin({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await adminSend('/auth/admin/login', 'POST', { email, password });
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      onLogin(res.admin);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-login-page">
      <div className="adm-login-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: '#0f172a', color: '#ffc20e', display: 'grid', placeItems: 'center' }}>
            <Lock size={20} />
          </div>
          <div>
            <div className="adm-eyebrow">NOVA Control Panel</div>
            <h1>Admin Sign In</h1>
          </div>
        </div>
        <p style={{ fontSize: 13, color: '#64748b' }}>
          Independent administrative session. Signing in here never affects your customer tab session.
        </p>
        {error && <div className="error-banner" style={{ margin: 0 }}>{error}</div>}
        <form className="form-stack" onSubmit={submit}>
          <label>
            Admin Email
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" required placeholder="Enter admin password" value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="adm-btn adm-btn-primary" style={{ padding: 12 }} disabled={busy}>
            {busy ? 'Authenticating…' : 'Sign in to Admin'}
          </button>
        </form>
        <Link to="/" style={{ fontSize: 12.5, color: '#4f46e5', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={14} /> Back to storefront
        </Link>
      </div>
    </div>
  );
}

function AdminProducts({ products, onAdd, onEdit, onToggleActive, onDelete }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const PER_PAGE = 20;

  useEffect(() => { setPage(1); }, [q, cat, status, sort]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products
      .filter(p => {
        if (cat && p.category !== cat) return false;
        if (status === 'Active' && !p.active) return false;
        if (status === 'Inactive' && p.active) return false;
        if (needle && !`${p.id} ${p.name} ${p.category} ${p.subCategory || ''}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sort === 'stock_asc') return totalStock(a) - totalStock(b);
        if (sort === 'price_asc') return a.price - b.price;
        if (sort === 'price_desc') return b.price - a.price;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
  }, [products, q, cat, status, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paged = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <div className="adm-card">
      <div className="adm-tools">
        <input style={{ flex: 1, minWidth: 200 }} placeholder="Search by ID, name, or type…" value={q} onChange={e => setQ(e.target.value)} />
        <select value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">All categories</option>
          {['Kurtis', 'Shirts', 'Jeans', 'T-Shirts', 'Baggy Pants', 'Formals', 'Leather Jackets', 'Jutti', 'Sarees'].map(c => <option key={c}>{c}</option>)}
        </select>
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All status</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="stock_asc">Lowest stock</option>
          <option value="price_asc">Price low-high</option>
          <option value="price_desc">Price high-low</option>
        </select>
        <button type="button" className="adm-btn adm-btn-primary" onClick={onAdd}><Plus size={15} /> Add product</button>
      </div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Showing {paged.length} of {filtered.length} products</div>
      <div className="table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>MRP / Offer</th>
              <th>GST</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map(p => {
              const st = totalStock(p);
              return (
                <tr key={p.id}>
                  <td>
                    <div className="adm-table-prod">
                      <img src={p.image} alt="" onError={e => { e.currentTarget.src = '/images/hero.png'; }} />
                      <div>
                        <strong>{p.name}</strong>
                        <small>{p.id}</small>
                      </div>
                    </div>
                  </td>
                  <td>{p.category}<div style={{ fontSize: 11, color: '#64748b' }}>{p.subCategory}</div></td>
                  <td className="mono">{money(p.mrp)}<div style={{ fontWeight: 700 }}>{money(p.price)}</div></td>
                  <td className="mono">{p.gstEnabled !== false && p.gst > 0 ? `${p.gst}%` : 'No'}</td>
                  <td><strong className="mono">{st}</strong> <div style={{ fontSize: 11, color: '#64748b' }}>{p.variants.length} variants</div></td>
                  <td><StatusPill value={p.active ? 'Active' : 'Inactive'} /></td>
                  <td>{formatDate(p.createdAt)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'nowrap', alignItems: 'center' }}>
                      <button type="button" className="adm-btn adm-btn-sm" onClick={() => onEdit(p)}>Edit</button>
                      <button type="button" className="adm-btn adm-btn-sm" onClick={() => onToggleActive(p)}>
                        {p.active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button type="button" className="adm-btn adm-btn-sm" style={{ color: '#dc2626' }} onClick={() => onDelete(p)} aria-label="Delete product">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Prev</button>
          <span className="mono" style={{ fontSize: 12 }}>Page {page} / {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

function AdminOrdersTable({ orders, onView }) {
  return (
    <div className="table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Amount</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {orders.map(o => (
            <tr key={o.id}>
              <td className="mono"><strong>{o.id}</strong></td>
              <td>{o.customer.name}<div style={{ fontSize: 11, color: '#64748b' }}>{o.customer.email}</div></td>
              <td>{formatDate(o.createdAt)}</td>
              <td className="mono"><strong>{money(o.total)}</strong></td>
              <td><StatusPill value={o.payment} /></td>
              <td><StatusPill value={o.status} /></td>
              <td><button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => onView(o)}>Manage</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!orders.length && <p style={{ padding: 16, color: '#64748b', fontSize: 13 }}>No matching orders.</p>}
    </div>
  );
}

function ProductEditor({ item, onSave }) {
  const [p, setP] = useState(() =>
    item
      ? structuredClone({ ...item, gstEnabled: item.gstEnabled ?? Number(item.gst || 0) > 0, images: item.images || [item.image] })
      : {
          name: '',
          description: '',
          category: 'Shirts',
          subCategory: 'Shirts',
          material: 'Cotton blend',
          image: '/images/hero.png',
          images: ['/images/hero.png'],
          mrp: 1999,
          price: 1499,
          gstEnabled: true,
          gst: 5,
          active: true,
          featured: false,
          variants: [{ colour: 'Black', size: 'M', stock: 10 }]
        }
  );
  const [matrixColours, setMatrixColours] = useState('Black, Cream');
  const [matrixSizes, setMatrixSizes] = useState('S, M, L, XL');
  const [matrixStock, setMatrixStock] = useState(5);

  const field = (k, v) => setP(x => ({ ...x, [k]: v }));
  const variant = (i, k, v) => field('variants', p.variants.map((x, j) => (i === j ? { ...x, [k]: v } : x)));

  function upload(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1_500_000) {
      e.target.setCustomValidity('Choose an image under 1.5 MB.');
      e.target.reportValidity();
      return;
    }
    e.target.setCustomValidity('');
    const r = new FileReader();
    r.onload = () => {
      field('image', r.result);
      field('images', [r.result, ...(p.images || []).filter(x => x !== r.result)]);
    };
    r.readAsDataURL(f);
  }

  function generateMatrix() {
    const cols = matrixColours.split(',').map(s => s.trim()).filter(Boolean);
    const szs = matrixSizes.split(',').map(s => s.trim()).filter(Boolean);
    if (!cols.length || !szs.length) return;
    const existing = new Map(p.variants.map(v => [`${v.colour.toLowerCase()}|${v.size.toLowerCase()}`, v]));
    const next = [];
    for (const c of cols) {
      for (const s of szs) {
        const key = `${c.toLowerCase()}|${s.toLowerCase()}`;
        next.push(existing.get(key) || { colour: c, size: s, stock: Math.max(0, Number(matrixStock) || 0) });
      }
    }
    field('variants', next);
  }

  return (
    <form className="form-stack" onSubmit={e => { e.preventDefault(); onSave({ ...p, gst: p.gstEnabled ? Number(p.gst) : 0 }); }}>
      <div className="form-grid">
        <label>Product name<input required value={p.name} onChange={e => field('name', e.target.value)} /></label>
        <label>Material<input required value={p.material || ''} onChange={e => field('material', e.target.value)} /></label>
        <label>
          Category
          <select value={p.category} onChange={e => field('category', e.target.value)}>
            {['Kurtis', 'Shirts', 'Jeans', 'T-Shirts', 'Baggy Pants', 'Formals', 'Leather Jackets', 'Jutti', 'Sarees'].map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Clothing type<input value={p.subCategory || ''} onChange={e => field('subCategory', e.target.value)} placeholder="Kurtis, shirts, jeans, sarees…" /></label>
      </div>
      <label>Description<textarea required rows={3} value={p.description} onChange={e => field('description', e.target.value)} /></label>

      <div className="form-grid">
        <label>MRP (₹)<input required type="number" min="1" step="0.01" value={p.mrp} onChange={e => field('mrp', Number(e.target.value))} /></label>
        <label>Offer Price (₹)<input required type="number" min="1" step="0.01" value={p.price} onChange={e => field('price', Number(e.target.value))} /></label>
      </div>

      <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
        <label className="check"><input type="checkbox" checked={p.gstEnabled} onChange={e => field('gstEnabled', e.target.checked)} /> GST Applicable (Yes/No)</label>
        {p.gstEnabled && (
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            GST %
            <input required type="number" min="0" max="100" step="0.5" style={{ width: 80 }} value={p.gst} onChange={e => field('gst', Number(e.target.value))} />
          </label>
        )}
        <label className="check"><input type="checkbox" checked={p.active} onChange={e => field('active', e.target.checked)} /> Active</label>
        <label className="check"><input type="checkbox" checked={p.featured} onChange={e => field('featured', e.target.checked)} /> Featured</label>
      </div>

      <div className="form-grid">
        <label>Primary Image URL / Path<input value={p.image} onChange={e => field('image', e.target.value)} /></label>
        <label>Upload image (under 1.5 MB)<input type="file" accept="image/*" onChange={upload} /></label>
      </div>

      <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontWeight: 600, fontSize: 12.5 }}>
          <Grid2x2 size={14} /> Quick colour × size matrix generator
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 0.6fr auto', gap: 8 }}>
          <input placeholder="Colours (comma separated)" value={matrixColours} onChange={e => setMatrixColours(e.target.value)} />
          <input placeholder="Sizes (comma separated)" value={matrixSizes} onChange={e => setMatrixSizes(e.target.value)} />
          <input type="number" min="0" placeholder="Stock" value={matrixStock} onChange={e => setMatrixStock(Number(e.target.value))} />
          <button type="button" className="adm-btn" onClick={generateMatrix}>Generate</button>
        </div>
      </div>

      <h3>Colour & Size Inventory ({p.variants.length} combinations)</h3>
      <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {p.variants.map((v, i) => (
          <div className="variant-row" key={i}>
            <input aria-label="Colour" required placeholder="Colour" value={v.colour} onChange={e => variant(i, 'colour', e.target.value)} />
            <input aria-label="Size" required placeholder="Size" value={v.size} onChange={e => variant(i, 'size', e.target.value)} />
            <input aria-label="Stock" required type="number" min="0" placeholder="Stock" value={v.stock} onChange={e => variant(i, 'stock', Number(e.target.value))} />
            <button type="button" className="adm-icon-btn" aria-label="Remove variant" onClick={() => field('variants', p.variants.filter((_, j) => j !== i))}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className="split">
        <button type="button" className="adm-btn" onClick={() => field('variants', [...p.variants, { colour: '', size: '', stock: 0 }])}>
          <Plus size={14} /> Add row
        </button>
        <button type="submit" className="adm-btn adm-btn-primary">Save product</button>
      </div>
    </form>
  );
}

function OrderManageModal({ order, onAction, onError }) {
  const [shipOpen, setShipOpen] = useState(false);
  const [trackingId, setTrackingId] = useState('');
  const [link, setLink] = useState('');
  const addr = a => (a ? [a.line, a.city, a.state, a.country, a.pin].filter(Boolean).join(', ') : '—');

  return (
    <div className="form-stack">
      <div className="split" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontFamily: 'var(--mono)', fontSize: 20 }}>{order.id}</h2>
          <div style={{ fontSize: 12, color: '#64748b' }}>{formatDateTime(order.createdAt)}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <StatusPill value={order.payment} />
          <StatusPill value={order.status} />
          {order.invoice && (
            <button type="button" className="adm-btn adm-btn-sm" onClick={() => downloadAdminInvoice(order.id, onError)}>
              <FileDown size={13} /> PDF
            </button>
          )}
        </div>
      </div>

      <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8, fontSize: 12.5 }}>
        <strong>{order.customer.name}</strong> · {order.customer.email} · {order.customer.mobile}<br />
        <strong>Shipping:</strong> {addr(order.customer.shipping)}<br />
        <strong>Billing:</strong> {addr(order.customer.billing)}
        {order.customer.gst && <><br /><strong>GST:</strong> {order.customer.gst.name} ({order.customer.gst.gstin})</>}
      </div>

      <div>
        {order.lines.map(l => (
          <div key={l.productId + l.colour + l.size} className="split" style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', fontSize: 13 }}>
            <div><strong>{l.name}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>{l.colour} / {l.size} × {l.quantity} (GST {l.gst || 0}%)</div></div>
            <span className="mono">{money(l.price * l.quantity)}</span>
          </div>
        ))}
        <div className="split" style={{ paddingTop: 10, fontWeight: 700 }}>
          <span>Total (Subtotal {money(order.subtotal)} + Tax {money(order.tax)} + Ship {money(order.shipping)})</span>
          <span className="mono">{money(order.total)}</span>
        </div>
      </div>

      {order.tracking && (
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: 10, borderRadius: 8, fontSize: 12.5 }}>
          <strong>Tracking ID:</strong> <span className="mono">{order.tracking.id}</span> ·{' '}
          <a href={order.tracking.link} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>
            Open link <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
          </a>
          {order.deliverAt && order.status === 'Shipped' && (
            <div style={{ marginTop: 4, color: '#1e40af' }}>Auto-delivery scheduled for: <strong>{formatDateTime(order.deliverAt)}</strong></div>
          )}
        </div>
      )}

      {order.status === 'Pending review' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="adm-btn adm-btn-success" onClick={() => onAction('approve', {})}>
            Approve as Success (Revalidate & Deduct Stock)
          </button>
          <button type="button" className="adm-btn adm-btn-danger" onClick={() => onAction('cancel', {})}>
            Mark as Cancelled
          </button>
        </div>
      )}

      {order.status === 'On Process' && order.payment === 'success' && (
        shipOpen ? (
          <form className="form-stack" style={{ background: '#f8fafc', padding: 14, borderRadius: 8, border: '1px solid #e2e8f0' }} onSubmit={e => { e.preventDefault(); onAction('ship', { trackingId, link }); }}>
            <h3>Shipment Information</h3>
            <label>Shipment Tracking ID<input required placeholder="e.g. BLUEDART-883421" value={trackingId} onChange={e => setTrackingId(e.target.value)} /></label>
            <label>Shipment Tracking URL<input required type="url" placeholder="https://tracking.example.com/..." value={link} onChange={e => setLink(e.target.value)} /></label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="adm-btn adm-btn-primary">Save Shipment & Mark Shipped</button>
              <button type="button" className="adm-btn" onClick={() => setShipOpen(false)}>Cancel</button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="adm-btn adm-btn-primary" onClick={() => setShipOpen(true)}>Mark as Shipped</button>
            <button type="button" className="adm-btn adm-btn-danger" onClick={() => onAction('cancel', {})}>Cancel Order</button>
          </div>
        )
      )}

      <div>
        <h3>Admin Action & Status History</h3>
        <div className="timeline">
          {(order.history || []).map((h, i) => (
            <div className="timeline-item" key={i} style={{ fontSize: 12.5 }}>
              <strong>{h.status}</strong> {h.actor && <span style={{ color: '#64748b' }}>by {h.actor}</span>}
              <div style={{ fontSize: 11, color: '#64748b' }}>{formatDateTime(h.at)}</div>
              {h.note && <div>{h.note}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsPanel({ initial, onSave }) {
  const [s, setS] = useState(initial);
  useEffect(() => { setS(initial); }, [initial]);
  return (
    <div className="adm-card" style={{ maxWidth: 620 }}>
      <h2>System Configuration Settings</h2>
      <p style={{ fontSize: 12.5, color: '#64748b', marginBottom: 16 }}>
        Changes are persisted to the database and take effect immediately across OTP auth, checkout, and the background auto-delivery scheduler.
      </p>
      <form className="form-stack" onSubmit={e => { e.preventDefault(); onSave(s); }}>
        <div className="form-grid">
          <label>Maximum invalid OTP attempts<input required type="number" min="1" max="20" value={s.maxOtpAttempts} onChange={e => setS({ ...s, maxOtpAttempts: Number(e.target.value) })} /></label>
          <label>Login lockout duration (minutes)<input required type="number" min="1" max="1440" value={s.lockoutMinutes} onChange={e => setS({ ...s, lockoutMinutes: Number(e.target.value) })} /></label>
          <label>OTP expiry duration (minutes)<input required type="number" min="1" max="60" value={s.otpMinutes} onChange={e => setS({ ...s, otpMinutes: Number(e.target.value) })} /></label>
          <label>Shipping charge (₹)<input required type="number" min="0" step="1" value={s.shipping} onChange={e => setS({ ...s, shipping: Number(e.target.value) })} /></label>
          <label>Automatic delivery duration<input required type="number" min="1" max="10000" value={s.deliveryDuration} onChange={e => setS({ ...s, deliveryDuration: Number(e.target.value) })} /></label>
          <label>
            Automatic delivery time unit
            <select value={s.deliveryUnit} onChange={e => setS({ ...s, deliveryUnit: e.target.value })}>
              {['seconds', 'minutes', 'hours', 'days'].map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
        </div>
        <button type="submit" className="adm-btn adm-btn-primary" style={{ alignSelf: 'flex-start' }}>Save configuration</button>
      </form>
    </div>
  );
}

export function AdminDashboard() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [admin, setAdmin] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState(null);
  const [userDetail, setUserDetail] = useState(null);

  const [orderQuery, setOrderQuery] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [orderPayment, setOrderPayment] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [userQuery, setUserQuery] = useState('');

  const showToast = msg => { setToast(msg); setTimeout(() => setToast(''), 3200); };

  // Check existing independent admin session on mount
  useEffect(() => {
    adminApi('/auth/admin/me')
      .then(d => setAdmin(d.admin))
      .catch(() => setAdmin(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const reload = () => {
    if (!admin) return;
    adminApi('/admin/overview')
      .then(d => { setData(d); setError(''); })
      .catch(e => {
        if (e.status === 401) { setAdmin(null); localStorage.removeItem(ADMIN_TOKEN_KEY); }
        else setError(e.message);
      });
  };

  useEffect(() => {
    if (!admin) return;
    reload();
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [admin?.id]);

  async function runAction(url, method, body, successMsg = 'Changes saved.') {
    try {
      const res = await adminSend(url, method, body);
      reload();
      setModal(null);
      showToast(successMsg);
      return res;
    } catch (e) {
      setError(e.message);
      return null;
    }
  }

  async function openUserDetail(u) {
    setModal({ type: 'user', item: u });
    setUserDetail(null);
    try {
      const d = await adminApi(`/admin/users/${u.id}`);
      setUserDetail(d);
    } catch (e) {
      setError(e.message);
    }
  }

  async function logout() {
    await adminSend('/auth/admin/logout', 'POST', {}).catch(() => {});
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdmin(null);
    setData(null);
    navigate('/admin/login');
  }

  if (authLoading) return <div className="adm-login-page"><p>Checking admin session…</p></div>;
  if (!admin) {
    if (pathname !== '/admin/login') return <Navigate to="/admin/login" replace />;
    return <AdminLogin onLogin={a => { setAdmin(a); navigate('/admin'); }} />;
  }
  if (pathname === '/admin/login') return <Navigate to="/admin" replace />;

  const failedPendingCount = (data?.orders || []).filter(o => o.status === 'Pending review').length;

  const navLinks = [
    ['/admin', 'Overview', LayoutDashboard, 0],
    ['/admin/products', 'Products', Package, 0],
    ['/admin/orders', 'Orders', ShoppingBag, failedPendingCount],
    ['/admin/users', 'Users', Users, 0],
    ['/admin/sales', 'Sales Reports', BarChart3, 0],
    ['/admin/notifications', 'Email Outbox', Bell, 0],
    ['/admin/settings', 'Settings', Settings, 0]
  ];

  const isActive = to => (to === '/admin' ? pathname === '/admin' || pathname === '/admin/' : pathname.startsWith(to));
  const title = navLinks.find(([to]) => isActive(to))?.[1] || 'Overview';

  const filteredOrders = (data?.orders || []).filter(o => {
    const q = orderQuery.trim().toLowerCase();
    if (q && !`${o.id} ${o.customer.name} ${o.customer.email}`.toLowerCase().includes(q)) return false;
    if (orderStatus && o.status !== orderStatus) return false;
    if (orderPayment && o.payment !== orderPayment) return false;
    if (orderDate && !o.createdAt.startsWith(orderDate)) return false;
    return true;
  });

  const filteredUsers = (data?.users || []).filter(u =>
    `${u.id} ${u.name} ${u.email} ${u.mobile}`.toLowerCase().includes(userQuery.trim().toLowerCase())
  );

  return (
    <div className="adm-shell">
      <aside className="adm-sidebar">
        <div className="adm-sidebar-brand">
          <Brand to="/admin" light />
          <span className="adm-badge">Admin Portal</span>
        </div>
        <nav>
          {navLinks.map(([to, label, Icon, badge]) => (
            <Link key={to} to={to} className={isActive(to) ? 'active' : ''}>
              <Icon size={17} /> {label}
              {badge > 0 && <span className="adm-nav-count">{badge}</span>}
            </Link>
          ))}
        </nav>
        <div className="adm-sidebar-footer">
          <div style={{ padding: '4px 10px', color: '#94a3b8' }}>
            <strong style={{ color: '#f8fafc', display: 'block' }}>{admin.name}</strong>
            {admin.email}
          </div>
          <Link to="/"><ArrowLeft size={14} /> Open Storefront</Link>
          <button type="button" onClick={logout}><LogOut size={14} /> Sign out admin</button>
        </div>
      </aside>

      <main className="adm-main">
        <div className="adm-topbar">
          <div>
            <div className="adm-eyebrow">NOVA Administration</div>
            <h1>{title}</h1>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="adm-meta-chip">{data?.storage === 'mongodb' ? 'MongoDB Connected' : 'Local Persistent Store'}</span>
            <span className="adm-meta-chip" style={{ background: data?.smtpConfigured ? '#dcfce7' : '#fef3c7', color: data?.smtpConfigured ? '#166534' : '#92400e' }}>
              {data?.smtpConfigured ? 'SMTP Active' : 'Mail Preview Mode'}
            </span>
            <button type="button" className="adm-btn adm-btn-sm" onClick={reload}><RefreshCw size={14} /> Refresh</button>
          </div>
        </div>

        {error && (
          <div className="error-banner split">
            <span>{error}</span>
            <button type="button" className="adm-btn adm-btn-sm" onClick={() => setError('')}>Dismiss</button>
          </div>
        )}

        {!data ? (
          <div className="adm-card">Loading admin workspace…</div>
        ) : (
          <Routes>
            <Route
              index
              element={
                <>
                  <div className="adm-kpi-grid">
                    <div className="adm-kpi success"><span>Total Sales</span><strong>{money(data.report.total)}</strong></div>
                    <div className="adm-kpi accent"><span>Total Orders</span><strong>{data.orders.length}</strong></div>
                    <div className="adm-kpi success"><span>Successful</span><strong>{data.report.successful}</strong></div>
                    <div className="adm-kpi danger"><span>Failed</span><strong>{data.report.failed}</strong></div>
                    <div className="adm-kpi"><span>Cancelled</span><strong>{data.report.cancelled}</strong></div>
                    <div className="adm-kpi"><span>On Process</span><strong>{data.report.onProcess}</strong></div>
                    <div className="adm-kpi"><span>Shipped</span><strong>{data.report.shipped}</strong></div>
                    <div className="adm-kpi success"><span>Delivered</span><strong>{data.report.delivered}</strong></div>
                    <div className="adm-kpi"><span>Total Customers</span><strong>{data.users.length}</strong></div>
                    <div className="adm-kpi"><span>Total Products</span><strong>{data.products.length}</strong></div>
                  </div>
                  <div className="adm-card">
                    <h2>Recent Orders</h2>
                    <AdminOrdersTable orders={data.orders.slice(0, 10)} onView={o => setModal({ type: 'order', id: o.id })} />
                  </div>
                </>
              }
            />
            <Route
              path="products"
              element={
                <AdminProducts
                  products={data.products}
                  onAdd={() => setModal({ type: 'product', item: null })}
                  onEdit={item => setModal({ type: 'product', item })}
                  onToggleActive={p => runAction(`/admin/products/${p.id}`, 'PUT', { ...p, active: !p.active }, `Product ${p.active ? 'deactivated' : 'activated'}.`)}
                  onDelete={p => {
                    if (confirm(`Delete or deactivate "${p.name}"?`)) {
                      runAction(`/admin/products/${p.id}`, 'DELETE', {}, 'Product removed or deactivated.');
                    }
                  }}
                />
              }
            />
            <Route
              path="orders"
              element={
                <div className="adm-card">
                  <div className="adm-tools">
                    <input style={{ flex: 1, minWidth: 200 }} placeholder="Search order ID, name, or email…" value={orderQuery} onChange={e => setOrderQuery(e.target.value)} />
                    <select value={orderStatus} onChange={e => setOrderStatus(e.target.value)}>
                      <option value="">All order statuses</option>
                      {['Pending review', 'On Process', 'Shipped', 'Delivered', 'Cancelled'].map(s => <option key={s}>{s}</option>)}
                    </select>
                    <select value={orderPayment} onChange={e => setOrderPayment(e.target.value)}>
                      <option value="">All payments</option>
                      <option value="success">Success</option>
                      <option value="failed">Failed</option>
                    </select>
                    <input type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} />
                  </div>
                  <AdminOrdersTable orders={filteredOrders} onView={o => setModal({ type: 'order', id: o.id })} />
                </div>
              }
            />
            <Route
              path="users"
              element={
                <div className="adm-card">
                  <div className="adm-tools">
                    <input style={{ flex: 1, maxWidth: 380 }} placeholder="Search user ID, name, email, mobile…" value={userQuery} onChange={e => setUserQuery(e.target.value)} />
                  </div>
                  <div className="table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>User ID</th>
                          <th>Customer</th>
                          <th>Mobile</th>
                          <th>Registered</th>
                          <th>Success Orders</th>
                          <th>Total Spent</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map(u => {
                          const okOrders = data.orders.filter(
                            o => (o.userId === u.id || o.customer.email.toLowerCase() === u.email.toLowerCase()) && o.payment === 'success' && o.status !== 'Cancelled'
                          );
                          return (
                            <tr key={u.id}>
                              <td className="mono">{u.id}</td>
                              <td><strong>{u.name || '—'}</strong><div style={{ fontSize: 11.5, color: '#64748b' }}>{u.email}</div></td>
                              <td>{u.mobile || '—'}</td>
                              <td>{formatDate(u.createdAt)}</td>
                              <td className="mono">{okOrders.length}</td>
                              <td className="mono"><strong>{money(okOrders.reduce((a, o) => a + o.total, 0))}</strong></td>
                              <td><StatusPill value={u.active ? 'Active' : 'Inactive'} /></td>
                              <td>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button type="button" className="adm-btn adm-btn-sm" onClick={() => openUserDetail(u)}>View</button>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-sm"
                                    onClick={() => runAction(`/admin/users/${u.id}`, 'PUT', { active: !u.active }, `User ${u.active ? 'deactivated' : 'activated'}.`)}
                                  >
                                    {u.active ? 'Deactivate' : 'Activate'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {!filteredUsers.length && <p style={{ padding: 16, color: '#64748b' }}>No customers registered yet.</p>}
                  </div>
                </div>
              }
            />
            <Route
              path="sales"
              element={
                <>
                  <div className="adm-kpi-grid">
                    <div className="adm-kpi success"><span>Actual Successful Sales</span><strong>{money(data.report.total)}</strong></div>
                    <div className="adm-kpi"><span>Total Orders</span><strong>{data.orders.length}</strong></div>
                    <div className="adm-kpi success"><span>Successful Orders</span><strong>{data.report.successful}</strong></div>
                    <div className="adm-kpi danger"><span>Failed (Excluded)</span><strong>{data.report.failed}</strong></div>
                    <div className="adm-kpi"><span>Cancelled (Excluded)</span><strong>{data.report.cancelled}</strong></div>
                  </div>
                  <BarChart title="Top Product-wise Sales" entries={(data.report.topProducts || []).slice(0, 10).map(x => [`${x.name} (${x.qty})`, x.revenue])} />
                  <div className="form-grid">
                    <BarChart title="Date-wise Sales" entries={Object.entries(data.report.byDate).sort().reverse().slice(0, 12)} />
                    <BarChart title="Monthly Sales Summary" entries={Object.entries(data.report.byMonth).sort().reverse()} />
                  </div>
                </>
              }
            />
            <Route
              path="notifications"
              element={
                <div className="adm-card">
                  <h2>Email Notification Outbox</h2>
                  <p style={{ fontSize: 12.5, color: '#64748b', marginBottom: 14 }}>
                    Every OTP, confirmation, failure, approval, cancellation, shipment, and delivery notification is logged here.
                  </p>
                  <div className="table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr><th>Time</th><th>Type</th><th>Event</th><th>Recipient</th><th>Order</th><th>Status</th><th>Attempts</th></tr>
                      </thead>
                      <tbody>
                        {(data.outbox || []).map(m => (
                          <tr key={m.id}>
                            <td>{formatDateTime(m.createdAt)}</td>
                            <td>{m.type || 'order'}</td>
                            <td><strong>{m.event}</strong></td>
                            <td>{m.to}{m.admin ? ' (+admin)' : ''}</td>
                            <td className="mono">{m.orderId || '—'}</td>
                            <td><StatusPill value={m.status || (m.sentAt ? 'sent' : 'pending')} /></td>
                            <td className="mono">{m.attempts}{m.lastError ? <div style={{ color: '#dc2626', fontSize: 10 }}>{m.lastError}</div> : null}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!data.outbox?.length && <p style={{ padding: 14, color: '#64748b' }}>No emails triggered yet.</p>}
                  </div>
                </div>
              }
            />
            <Route
              path="settings"
              element={<SettingsPanel initial={data.settings} onSave={b => runAction('/admin/settings', 'PUT', b, 'Settings saved and applied.')} />}
            />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        )}
      </main>

      {modal?.type === 'product' && (
        <Modal theme="admin" wide title={modal.item ? 'Edit Product' : 'Add New Product'} onClose={() => setModal(null)}>
          <ProductEditor
            item={modal.item}
            onSave={b => runAction(modal.item ? `/admin/products/${modal.item.id}` : '/admin/products', modal.item ? 'PUT' : 'POST', b, 'Product saved.')}
          />
        </Modal>
      )}

      {modal?.type === 'order' && (() => {
        const currentOrder = data?.orders.find(o => o.id === modal.id);
        if (!currentOrder) return null;
        return (
          <Modal theme="admin" wide title="Order Management" onClose={() => setModal(null)}>
            <OrderManageModal
              order={currentOrder}
              onAction={(act, body) => runAction(`/admin/orders/${currentOrder.id}/${act}`, 'POST', body, `Order updated (${act}).`)}
              onError={setError}
            />
          </Modal>
        );
      })()}

      {modal?.type === 'user' && (
        <Modal theme="admin" wide title="Customer Record" onClose={() => setModal(null)}>
          <h2 style={{ fontFamily: 'var(--sans)' }}>{modal.item.name || modal.item.email}</h2>
          <p style={{ fontSize: 13, color: '#64748b' }}>{modal.item.id} · {modal.item.email} · {modal.item.mobile || 'No mobile'}</p>
          {!userDetail ? (
            <p>Loading customer history & wishlist…</p>
          ) : (
            <>
              <h3 style={{ marginTop: 14 }}>Order History ({userDetail.orders.length})</h3>
              <AdminOrdersTable orders={userDetail.orders} onView={o => setModal({ type: 'order', id: o.id })} />
              <h3 style={{ marginTop: 16 }}>Saved Wishlist ({userDetail.wishlist.length})</h3>
              {!userDetail.wishlist.length ? (
                <p style={{ fontSize: 13, color: '#64748b' }}>Wishlist is empty.</p>
              ) : (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                  {userDetail.wishlist.map(p => (
                    <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 8, padding: 8, fontSize: 12 }}>
                      <img src={p.image} alt="" style={{ width: 34, height: 42, objectFit: 'cover', borderRadius: 4 }} />
                      <div><strong>{p.name}</strong><div className="mono">{money(p.price)}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Modal>
      )}

      {toast && <div role="status" className="toast">{toast}</div>}
    </div>
  );
}
