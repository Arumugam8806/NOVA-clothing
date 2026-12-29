import React, { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Heart,
  UserRound,
  LogOut,
  FileDown,
  Save,
  ArrowLeft,
  Mail,
  ShieldCheck,
  ExternalLink,
  RefreshCw
} from 'lucide-react';
import { useShop, api, send, money, formatDate, formatDateTime, StatusPill, Empty, USER_TOKEN_KEY, API_BASE_URL } from './shared';
import { AddressFields, WishlistView } from './shop';

export function OtpLoginForm({ subtitle = 'Enter your email to receive a passwordless one-time login code.', onSuccess }) {
  const { setUser, notify, syncUserData } = useShop();
  const [mode, setMode] = useState('signin');
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState({ name: '', age: '', gender: '' });
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [deliveryNotice, setDeliveryNotice] = useState('');
  const [deliveryRequestId, setDeliveryRequestId] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (!deliveryRequestId) return;
    let cancelled = false;
    let timer;
    let checks = 0;
    const checkDelivery = async () => {
      try {
        const res = await send('/auth/otp/status', 'POST', { requestId: deliveryRequestId });
        if (cancelled) return;
        if (res.deliveryStatus === 'sent') {
          setDeliveryNotice('A one-time code was sent to this email address.');
          setDeliveryRequestId('');
          return;
        }
        if (res.deliveryStatus === 'failed') {
          setDeliveryNotice(res.deliveryError || 'Email delivery failed. Check the address or try resending in 30 seconds.');
          setDeliveryRequestId('');
          return;
        }
        if (res.deliveryStatus === 'preview') {
          setDeliveryNotice('Email delivery is not enabled on this server. Contact the store team to configure email delivery.');
          setDeliveryRequestId('');
          return;
        }
      } catch {
        if (cancelled) return;
      }
      checks += 1;
      if (checks >= 20) {
        setDeliveryNotice('Email delivery is taking longer than usual. Check spam or try resending in 30 seconds.');
        setDeliveryRequestId('');
        return;
      }
      timer = setTimeout(checkDelivery, 1000);
    };
    timer = setTimeout(checkDelivery, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deliveryRequestId]);

  async function requestCode(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    setDeliveryRequestId('');
    try {
      const res = await send('/auth/otp/request', 'POST', {
        email,
        ...(mode === 'register' ? { profile: { ...profile, age: Number(profile.age) } } : {})
      });
      setEmail(res.email);
      setExpiresAt(res.expiresAt);
      setCooldown(res.resendCooldown || 30);
      setDevOtp(res.devOtp || '');
      setOtp('');
      setStep('otp');
      if (!res.smtpConfigured) {
        setDeliveryNotice('Local preview code generated.');
        setDeliveryRequestId('');
        notify('OTP generated (preview mode).');
      } else if (res.deliveryStatus === 'sent') {
        setDeliveryNotice('A one-time code was sent to this email address.');
        setDeliveryRequestId('');
        notify('OTP sent to your email address.');
      } else {
        setDeliveryNotice('Sending a one-time code to this email address…');
        setDeliveryRequestId(res.outboxId || '');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await send('/auth/otp/verify', 'POST', { email, otp });
      localStorage.setItem(USER_TOKEN_KEY, res.token);
      setUser(res.user);
      await syncUserData(res.user);
      notify(`Welcome back, ${res.user.name || res.user.email}!`);
      if (onSuccess) onSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-stack">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <ShieldCheck size={24} color="#566517" />
        <div>
          <span className="eyebrow">Passwordless Login</span>
          <h2 style={{ fontSize: 24 }}>{mode === 'register' ? 'Create Your Account' : 'Email OTP Sign In'}</h2>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{subtitle}</p>

      {error && <div className="error-banner">{error}</div>}

      {step === 'email' ? (
        <form className="form-stack" onSubmit={requestCode}>
          {mode === 'register' && <div className="form-grid">
            <label>Full name
              <input required minLength={2} maxLength={100} autoComplete="name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} />
            </label>
            <label>Age
              <input required type="number" min="1" max="120" inputMode="numeric" value={profile.age} onChange={e => setProfile(p => ({ ...p, age: e.target.value }))} />
            </label>
            <label>Gender
              <select required value={profile.gender} onChange={e => setProfile(p => ({ ...p, gender: e.target.value }))}>
                <option value="">Choose an option</option>
                <option>Woman</option>
                <option>Man</option>
                <option>Non-binary</option>
                <option>Other</option>
                <option>Prefer not to say</option>
              </select>
            </label>
          </div>}
          <label>
            Email address
            <input type="email" required autoFocus autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            <Mail size={16} /> {busy ? 'Sending OTP…' : mode === 'register' ? 'Create Account & Send OTP' : 'Send OTP Code'}
          </button>
          <p className="muted" style={{ fontSize: 12, margin: 0 }}>
            {mode === 'register' ? 'We’ll save your profile after you verify your email.' : 'New to NOVA?'}
            {' '}
            <button type="button" className="text-link" onClick={() => { setMode(mode === 'register' ? 'signin' : 'register'); setError(''); }}>
              {mode === 'register' ? 'Sign in instead' : 'Create an account'}
            </button>
          </p>
        </form>
      ) : (
        <form className="form-stack" onSubmit={verifyCode}>
          <div className={deliveryNotice.startsWith('Email delivery') || deliveryNotice.startsWith('We could not') ? 'error-banner' : deliveryNotice.startsWith('Sending') ? 'notice' : 'success-banner'} style={{ margin: 0 }}>
            {deliveryNotice} <strong>{email}</strong>
            {expiresAt && <div style={{ fontSize: 11.5, marginTop: 2 }}>Expires at {new Date(expiresAt).toLocaleTimeString('en-IN')}</div>}
          </div>
          {devOtp && (
            <div className="dev-otp-box">
              <div><strong>SMTP not configured — local preview OTP:</strong></div>
              <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong>{devOtp}</strong>
                <button type="button" className="text-link" onClick={() => setOtp(devOtp)}>Auto-fill</button>
              </div>
            </div>
          )}
          <label>
            Enter 6-digit OTP
            <input
              className="otp-input"
              required
              autoFocus
              maxLength={6}
              inputMode="numeric"
              pattern="\d{6}"
              placeholder="000000"
              value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
          <button type="submit" className="primary" disabled={busy || otp.length !== 6}>
            {busy ? 'Verifying…' : mode === 'register' ? 'Verify Email & Create Account' : 'Verify & Sign In'}
          </button>
          <div className="split" style={{ fontSize: 12 }}>
            <button type="button" className="text-link" onClick={() => { setStep('email'); setError(''); setDevOtp(''); setDeliveryRequestId(''); }}>Change email</button>
            <button type="button" className="text-link" disabled={cooldown > 0 || busy} onClick={requestCode}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function UserLoginPage() {
  const { user } = useShop();
  const navigate = useNavigate();
  if (user) return <Navigate to="/user" replace />;
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <OtpLoginForm onSuccess={() => navigate('/user')} />
        <Link className="text-link" to="/" style={{ alignSelf: 'center', marginTop: 6 }}>
          <ArrowLeft size={14} /> Return to storefront
        </Link>
      </div>
    </div>
  );
}

function downloadInvoice(orderId, notify) {
  const token = localStorage.getItem(USER_TOKEN_KEY) || '';
  fetch(`${API_BASE_URL}/api/invoices/${orderId}`, {
    credentials: 'include',
    headers: token ? { 'X-User-Token': token } : {}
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
    .catch(e => notify(e.message));
}

function UserOverview() {
  const { notify } = useShop();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/user/overview').then(setData).catch(e => setError(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  if (error) return <div className="error-banner">{error}</div>;
  if (!data) return <p>Loading dashboard overview…</p>;

  const m = data.metrics;
  return (
    <>
      <div className="split">
        <h2>Overview</h2>
        <button type="button" className="secondary" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      <div className="metric-grid">
        <div className="metric"><span className="eyebrow">Successful Orders</span><strong>{m.totalSuccessful}</strong></div>
        <div className="metric"><span className="eyebrow">Processing</span><strong>{m.processing}</strong></div>
        <div className="metric"><span className="eyebrow">Shipped</span><strong>{m.shipped}</strong></div>
        <div className="metric"><span className="eyebrow">Delivered</span><strong>{m.delivered}</strong></div>
        <div className="metric"><span className="eyebrow">Wishlist</span><strong>{m.wishlist}</strong></div>
      </div>
      <h3>Recent orders</h3>
      <UserOrdersTable orders={data.recentOrders} notify={notify} />
    </>
  );
}

function UserOrdersTable({ orders, notify }) {
  if (!orders?.length) {
    return (
      <Empty title="No orders yet">
        <p>Your completed orders (and any admin-reviewed failed orders) will appear here.</p>
        <Link className="primary" to="/collection">Start shopping</Link>
      </Empty>
    );
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Date</th>
            <th>Products</th>
            <th>Total</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {orders.map(o => (
            <tr key={o.id}>
              <td className="mono"><strong>{o.id}</strong></td>
              <td>{formatDate(o.createdAt)}</td>
              <td>{o.lines.map(l => `${l.name} (×${l.quantity})`).slice(0, 2).join(', ')}{o.lines.length > 2 ? ` +${o.lines.length - 2}` : ''}</td>
              <td className="mono"><strong>{money(o.total)}</strong></td>
              <td><StatusPill value={o.payment} /></td>
              <td><StatusPill value={o.status} /></td>
              <td>
                <Link className="text-link" to={`/user/orders/${o.id}`}>View</Link>
                {o.invoice && (
                  <button type="button" className="text-link" onClick={() => downloadInvoice(o.id, notify)}>
                    <FileDown size={14} /> PDF
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UserOrdersPage() {
  const { notify } = useShop();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    api('/user/orders')
      .then(d => { setOrders(d); setError(''); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <div className="split">
        <h2>My Orders</h2>
        <button type="button" className="secondary" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {loading ? <p>Loading your orders…</p> : <UserOrdersTable orders={orders} notify={notify} />}
    </>
  );
}

function UserOrderDetailPage() {
  const { id } = useParams();
  const { notify } = useShop();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    api(`/user/orders/${id}`).then(setOrder).catch(e => setError(e.message));
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [id]);

  if (error) return <div className="error-banner">{error} <Link className="text-link" to="/user/orders">Back to orders</Link></div>;
  if (!order) return <p>Loading order details…</p>;

  const addr = a => (a ? [a.line, a.city, a.state, a.country, a.pin].filter(Boolean).join(', ') : '—');
  return (
    <>
      <div className="split" style={{ flexWrap: 'wrap' }}>
        <div>
          <Link className="text-link" to="/user/orders"><ArrowLeft size={14} /> My orders</Link>
          <h2 style={{ marginTop: 8 }}>{order.id}</h2>
          <p className="muted" style={{ fontSize: 12.5 }}>Placed on {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="choices">
          <StatusPill value={order.payment} />
          <StatusPill value={order.status} />
          {order.invoice && (
            <button type="button" className="primary" onClick={() => downloadInvoice(order.id, notify)}>
              <FileDown size={15} /> Download Invoice
            </button>
          )}
        </div>
      </div>

      <div className="order-detail-grid">
        <div>
          <h3>Ordered items</h3>
          {order.lines.map(l => (
            <div className="cart-row" key={l.productId + l.colour + l.size}>
              <img src={l.image || '/images/hero.png'} alt={l.name} />
              <div className="cart-row-body">
                <h3>{l.name}</h3>
                <p>{l.colour} / {l.size} × {l.quantity}</p>
                <p className="mono">MRP {money(l.mrp)} · Offer {money(l.price)} {l.gst ? `· GST ${l.gst}%` : ''}</p>
              </div>
              <strong className="mono">{money(l.price * l.quantity)}</strong>
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            <div className="summary-line"><span>Subtotal</span><strong className="mono">{money(order.subtotal)}</strong></div>
            <div className="summary-line"><span>GST / Tax</span><strong className="mono">{money(order.tax)}</strong></div>
            <div className="summary-line"><span>Shipping</span><strong className="mono">{money(order.shipping)}</strong></div>
            <div className="summary-line summary-total"><span>Total</span><strong className="mono">{money(order.total)}</strong></div>
          </div>
        </div>

        <div className="form-stack">
          {order.tracking && (
            <div className="success-banner" style={{ margin: 0 }}>
              <strong>Shipment Tracking</strong>
              <p style={{ margin: '4px 0' }}>Tracking ID: <span className="mono">{order.tracking.id}</span></p>
              <a className="text-link" href={order.tracking.link} target="_blank" rel="noreferrer">
                Track package <ExternalLink size={13} />
              </a>
            </div>
          )}
          <div className="notice" style={{ margin: 0 }}>
            <strong>Shipping Address</strong>
            <p style={{ margin: '4px 0 0' }}>{addr(order.customer.shipping)}</p>
          </div>
          <div className="notice" style={{ margin: 0 }}>
            <strong>Billing Address</strong>
            <p style={{ margin: '4px 0 0' }}>{addr(order.customer.billing)}</p>
          </div>
          {order.customer.gst && (
            <div className="notice" style={{ margin: 0 }}>
              <strong>GST Details</strong>
              <p style={{ margin: '4px 0 0' }}>{order.customer.gst.name} · {order.customer.gst.gstin}<br />{order.customer.gst.address}, {order.customer.gst.state}</p>
            </div>
          )}
          <div>
            <h3>Status History</h3>
            <div className="timeline">
              {(order.history || []).map((h, i) => (
                <div className="timeline-item" key={i}>
                  <strong>{h.status}</strong>
                  <div className="muted" style={{ fontSize: 11.5 }}>{formatDateTime(h.at)}</div>
                  {h.note && <div style={{ fontSize: 12 }}>{h.note}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function UserProfilePage() {
  const { user, setUser, notify } = useShop();
  const [draft, setDraft] = useState({
    name: user?.name || '',
    mobile: user?.mobile || '',
    shipping: user?.shipping || { line: '', city: '', state: '', country: 'India', pin: '' },
    billing: user?.billing || { line: '', city: '', state: '', country: 'India', pin: '' },
    gst: user?.gst || { name: '', gstin: '', address: '', state: '' }
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/user/profile').then(u => {
      setDraft({
        name: u.name || '',
        age: u.age ?? '',
        gender: u.gender || '',
        mobile: u.mobile || '',
        shipping: u.shipping || { line: '', city: '', state: '', country: 'India', pin: '' },
        billing: u.billing || { line: '', city: '', state: '', country: 'India', pin: '' },
        gst: u.gst || { name: '', gstin: '', address: '', state: '' }
      });
    }).catch(() => {});
  }, []);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await send('/user/profile', 'PUT', {
        ...draft,
        age: draft.age === '' ? undefined : Number(draft.age),
        gst: draft.gst?.gstin ? draft.gst : null
      });
      setUser(updated);
      notify('Profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={save}>
      <h2>Profile, Addresses & GST</h2>
      {error && <div className="error-banner">{error}</div>}
      <div className="form-grid">
        <label>Full name<input value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} /></label>
        <label>Age<input type="number" min="1" max="120" value={draft.age} onChange={e => setDraft(d => ({ ...d, age: e.target.value }))} /></label>
        <label>Gender
          <select value={draft.gender} onChange={e => setDraft(d => ({ ...d, gender: e.target.value }))}>
            <option value="">Choose an option</option>
            <option>Woman</option>
            <option>Man</option>
            <option>Non-binary</option>
            <option>Other</option>
            <option>Prefer not to say</option>
          </select>
        </label>
        <label>Mobile number<input value={draft.mobile} onChange={e => setDraft(d => ({ ...d, mobile: e.target.value }))} /></label>
        <label style={{ gridColumn: '1 / -1' }}>Registered email (read-only)<input disabled value={user?.email || ''} /></label>
      </div>
      <h3>Default Shipping Address</h3>
      <AddressFields value={draft.shipping} onChange={v => setDraft(d => ({ ...d, shipping: v }))} />
      <h3>Default Billing Address</h3>
      <AddressFields value={draft.billing} onChange={v => setDraft(d => ({ ...d, billing: v }))} />
      <h3>Business GST Details (optional)</h3>
      <div className="form-grid">
        <label>Business name<input value={draft.gst?.name || ''} onChange={e => setDraft(d => ({ ...d, gst: { ...d.gst, name: e.target.value } }))} /></label>
        <label>GSTIN<input value={draft.gst?.gstin || ''} onChange={e => setDraft(d => ({ ...d, gst: { ...d.gst, gstin: e.target.value.toUpperCase() } }))} placeholder="29ABCDE1234F1Z5" /></label>
        <label>Business address<input value={draft.gst?.address || ''} onChange={e => setDraft(d => ({ ...d, gst: { ...d.gst, address: e.target.value } }))} /></label>
        <label>State<input value={draft.gst?.state || ''} onChange={e => setDraft(d => ({ ...d, gst: { ...d.gst, state: e.target.value } }))} /></label>
      </div>
      <button type="submit" className="primary" style={{ alignSelf: 'flex-start' }} disabled={saving}>
        <Save size={15} /> {saving ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}

export function UserDashboard() {
  const { user, userAuthLoading, logoutUser } = useShop();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (pathname === '/user/login') return <UserLoginPage />;
  if (userAuthLoading) return <main className="page"><p>Checking session…</p></main>;
  if (!user) return <Navigate to="/user/login" replace />;

  const isActive = path => (path === '/user' ? pathname === '/user' || pathname === '/user/' : pathname.startsWith(path));

  const links = [
    ['/user', 'Overview', LayoutDashboard],
    ['/user/orders', 'My Orders', Package],
    ['/user/wishlist', 'Wishlist', Heart],
    ['/user/profile', 'Profile & GST', UserRound]
  ];

  return (
    <main className="page account-page">
      <div className="page-heading">
        <span className="eyebrow">Customer Account</span>
        <h1>My Dashboard</h1>
      </div>
      <div className="account-layout">
        <aside className="account-nav">
          <div className="account-user-chip">
            <strong>{user.name || 'Customer'}</strong>
            <span>{user.email}</span>
          </div>
          {links.map(([to, label, Icon]) => (
            <Link key={to} to={to} className={isActive(to) ? 'active' : ''}>
              <Icon size={17} /> {label}
            </Link>
          ))}
          <button
            type="button"
            onClick={async () => {
              await logoutUser();
              navigate('/');
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </aside>

        <section className="account-panel">
          <Routes>
            <Route index element={<UserOverview />} />
            <Route path="orders" element={<UserOrdersPage />} />
            <Route path="orders/:id" element={<UserOrderDetailPage />} />
            <Route path="wishlist" element={<><h2>My Wishlist</h2><WishlistView embedded /></>} />
            <Route path="profile" element={<UserProfilePage />} />
            <Route path="*" element={<Navigate to="/user" replace />} />
          </Routes>
        </section>
      </div>
    </main>
  );
}
