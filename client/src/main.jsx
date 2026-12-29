import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation, useNavigate, Link } from 'react-router-dom';
import { Search, Heart, UserRound, ShoppingBag, ArrowRight, Minus, Plus, Trash2 } from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AppContext, ErrorBoundary, useShop, useStored, api, send, Modal, Brand, money, USER_TOKEN_KEY } from './shared';
import { Home, Collection, Product, Checkout, WishlistView, OrderResult, VariantPickerModal } from './shop';
import { UserDashboard, OtpLoginForm } from './UserDashboard';
import { AdminDashboard } from './AdminDashboard';
import './style.css';

function Header() {
  const { cart, products, setDrawer, wishIds, user } = useShop();
  const [query, setQuery] = useState('');
  const [dropOpen, setDropOpen] = useState(false);
  const navigate = useNavigate();
  const searchRef = useRef(null);
  const count = cart.reduce((a, c) => a + c.quantity, 0);

  useEffect(() => {
    const fn = e => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setDropOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const matches = query.trim()
    ? products.filter(p => `${p.name} ${p.category} ${p.subCategory || ''}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 7)
    : [];
  const submitSearch = e => {
    e.preventDefault();
    if (!query.trim()) return;
    setDropOpen(false);
    navigate(`/collection?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <>
      <div className="promo-bar"><strong>NEW SEASON</strong> · Clothing for every orbit · Live colour & size stock · Free shipping available</div>
      <header className="site-header">
        <Brand />
        <div className="header-search" ref={searchRef}>
          <form className="header-search-input" onSubmit={submitSearch}>
            <Search size={17} color="#566517" />
            <input type="search" placeholder="Search kurtis, shirts, jeans…" value={query} onFocus={() => setDropOpen(true)} onChange={e => { setQuery(e.target.value); setDropOpen(true); }} aria-label="Search products" />
          </form>
          {dropOpen && query.trim() && (
            <div className="header-search-drop">
              {matches.length ? <>
                {matches.map(p => (
                  <button type="button" key={p.id} className="header-search-item" onClick={() => { setDropOpen(false); setQuery(''); navigate(`/product/${p.id}`); }}>
                    <img src={p.image} alt="" /><div><strong>{p.name}</strong><span>{p.subCategory || p.category} · {money(p.price)}</span></div>
                  </button>
                ))}
                <button type="button" className="header-search-item" style={{ justifyContent: 'center', fontWeight: 600 }} onClick={submitSearch}>View all results for “{query}” <ArrowRight size={14} /></button>
              </> : <div style={{ padding: 14, fontSize: 12.5, color: '#566517' }}>No matching products found.</div>}
            </div>
          )}
        </div>
        <div className="header-actions">
          <button type="button" className="icon" aria-label="Wishlist" onClick={() => navigate('/wishlist')}>
            <Heart size={19} />{user && wishIds.length > 0 && <span className="icon-badge">{wishIds.length}</span>}
          </button>
          <button type="button" className="account-btn" aria-label="Account" onClick={() => navigate(user ? '/user' : '/user/login')}>
            {user && <span className="account-dot" />}<UserRound size={16} /><span className="acct-label">{user ? (user.name?.split(' ')[0] || 'Account') : 'Sign In'}</span>
          </button>
          <button type="button" className="icon bag" aria-label={`Cart, ${count} items`} onClick={() => setDrawer(true)}>
            <ShoppingBag size={19} /><span>{String(count).padStart(2, '0')}</span>
          </button>
        </div>
      </header>
    </>
  );
}
function CartDrawer() {
  const { cart, setCart, drawer, setDrawer, notify, refresh, user, openLogin } = useShop();
  const [validation, setValidation] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const revalidate = useCallback(() => {
    if (!drawer || !cart.length) {
      setValidation(null);
      return;
    }
    send('/cart/validate', 'POST', { items: cart })
      .then(setValidation)
      .catch(e => notify(e.message));
  }, [drawer, cart, notify]);

  useEffect(() => {
    if (!drawer) return;
    refresh();
    revalidate();
  }, [drawer, cart]);

  async function adjust(index, delta) {
    const item = cart[index];
    if (!item) return;
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      setCart(cart.filter((_, j) => j !== index));
      return;
    }
    const next = cart.map((c, i) => (i === index ? { ...c, quantity: nextQty } : c));
    if (delta > 0) {
      setBusy(true);
      try {
        await send('/cart/quote', 'POST', { items: next });
        setCart(next);
      } catch (e) {
        notify(e.message);
        revalidate();
      } finally {
        setBusy(false);
      }
    } else {
      setCart(next);
    }
  }

  async function proceed() {
    if (!user) {
      openLogin('Sign in with your email OTP before proceeding to checkout.');
      return;
    }
    setBusy(true);
    try {
      await send('/cart/quote', 'POST', { items: cart });
      setDrawer(false);
      navigate('/checkout');
    } catch (e) {
      notify(e.message);
      revalidate();
    } finally {
      setBusy(false);
    }
  }

  if (!drawer) return null;

  const lines = validation?.lines || [];
  const hasIssues = validation && !validation.valid;

  return (
    <Modal title="Shopping Bag" drawer onClose={() => setDrawer(false)}>
      {!cart.length ? (
        <div className="empty" style={{ border: 0 }}>
          <h2>Your bag is empty</h2>
          <p>Discover 160+ garments, footwear, and accessories.</p>
          <Link className="primary" to="/collection" onClick={() => setDrawer(false)}>Explore catalog <ArrowRight size={15} /></Link>
        </div>
      ) : (
        <>
          <div className="cart-items">
            {(lines.length ? lines : cart).map((row, i) => (
              <div className="cart-row" key={`${row.productId}-${row.colour}-${row.size}`}>
                <img src={row.image || '/images/hero.png'} alt={row.name || ''} />
                <div className="cart-row-body">
                  <h3>{row.name || 'Loading…'}</h3>
                  <p>{row.colour} / {row.size}</p>
                  <div className="mono" style={{ fontSize: 12.5 }}>
                    {money(row.price)} × {row.quantity} = <strong>{money((row.price || 0) * row.quantity)}</strong>
                  </div>
                  <div className="stepper" style={{ marginTop: 8 }}>
                    <button type="button" aria-label="Decrease quantity" disabled={busy} onClick={() => adjust(i, -1)}><Minus size={13} /></button>
                    <span>{row.quantity}</span>
                    <button type="button" aria-label="Increase quantity" disabled={busy} onClick={() => adjust(i, 1)}><Plus size={13} /></button>
                  </div>
                  {row.issue && <div className="cart-issue">{row.issue}</div>}
                </div>
                <button
                  type="button"
                  className="icon"
                  aria-label="Remove item"
                  onClick={() => setCart(cart.filter((_, j) => i !== j))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          {hasIssues && (
            <div className="error-banner" style={{ margin: '10px 0' }}>
              Stock has changed for one or more items. Remove or adjust quantities before checkout.
            </div>
          )}
          <div className="drawer-bottom">
            <div className="split"><span>Subtotal</span><strong className="mono">{money(validation?.subtotal || 0)}</strong></div>
            <div className="split" style={{ fontSize: 12, opacity: 0.8 }}><span>Estimated GST</span><span className="mono">{money(validation?.tax || 0)}</span></div>
            <button type="button" className="primary" disabled={!validation || hasIssues || busy} onClick={proceed}>
              Proceed to checkout <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div>
        <Brand light />
        <p style={{ marginTop: 10, maxWidth: 320, opacity: 0.85 }}>
          A focused edit of kurtis, shirts, denim, sarees, and everyday layers. Real-time colour-size inventory and instant GST invoicing.
        </p>
      </div>
      <div>
        <span className="eyebrow">Shop</span>
        <Link to="/collection">All Products</Link>
        <Link to="/collection?category=Kurtis">Kurtis</Link>
        <Link to="/collection?category=Shirts">Shirts</Link>
        <Link to="/collection?category=Jeans">Jeans</Link>
        <Link to="/collection?category=T-Shirts">T-Shirts</Link>
        <Link to="/collection?category=Baggy%20Pants">Baggy Pants</Link>
        <Link to="/collection?category=Formals">Formals</Link>
        <Link to="/collection?category=Leather%20Jackets">Leather Jackets</Link>
        <Link to="/collection?category=Jutti">Jutti</Link>
        <Link to="/collection?category=Sarees">Sarees</Link>
      </div>
      <div>
        <span className="eyebrow">Account</span>
        <Link to="/user">My Dashboard</Link>
        <Link to="/user/orders">Order History</Link>
        <Link to="/wishlist">Wishlist</Link>
        <Link to="/checkout">Checkout</Link>
      </div>
      <div>
        <span className="eyebrow">Studio & Contact</span>
        <a href="mailto:studio@nova.example">studio@nova.example</a>
        <span style={{ opacity: 0.8, fontSize: 12.5 }}>42 MG Road, Bengaluru</span>
      </div>
      <small>© {new Date().getFullYear()} NOVA CLOTHINGS · FULL-STACK E-COMMERCE APPLICATION</small>
    </footer>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname === '/') return undefined;
    gsap.registerPlugin(ScrollTrigger);
    const target = pathname.startsWith('/admin') ? document.querySelector('.adm-main') : document.querySelector('.page');
    if (!target) return undefined;
    const sections = [...target.children].filter(element => element.getBoundingClientRect().height > 0);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      gsap.fromTo(target, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: .55, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
      if (!reduced) {
        const transitions = [
          { from: { y: 45, autoAlpha: 0 }, to: { y: 0, autoAlpha: 1 } },
          { from: { x: 48, rotateY: -5, autoAlpha: 0 }, to: { x: 0, rotateY: 0, autoAlpha: 1 } },
          { from: { y: 34, scale: .965, clipPath: 'inset(0 0 12%)', autoAlpha: 0 }, to: { y: 0, scale: 1, clipPath: 'inset(0 0 0%)', autoAlpha: 1 } },
          { from: { x: -42, autoAlpha: 0 }, to: { x: 0, autoAlpha: 1 } },
          { from: { y: 38, scale: .97, autoAlpha: 0 }, to: { y: 0, scale: 1, autoAlpha: 1 } }
        ];
        sections.forEach((section, index) => {
          const transition = transitions[index % transitions.length];
          gsap.fromTo(section, transition.from, { ...transition.to, duration: .9, ease: 'power4.out', scrollTrigger: { trigger: section, start: 'top 87%', once: true } });
        });
        if (target.scrollHeight > window.innerHeight + 60 && sections.length > 1) {
          const points = () => {
            const top = target.getBoundingClientRect().top + window.scrollY;
            const travel = Math.max(1, target.scrollHeight - window.innerHeight);
            return [0, ...sections.map(section => Math.max(0, Math.min(1, (section.getBoundingClientRect().top + window.scrollY - top) / travel))), 1];
          };
          ScrollTrigger.create({
            trigger: target,
            start: 'top top',
            end: 'bottom bottom',
            invalidateOnRefresh: true,
            snap: { snapTo: progress => { const stops = points(); return stops.reduce((best, point) => Math.abs(point - progress) < Math.abs(best - progress) ? point : best, stops[0]); }, delay: .08, duration: { min: .2, max: .58 }, ease: 'power3.inOut', inertia: false }
          });
        }
      }
    }, target);
    return () => ctx.revert();
  }, [pathname]);
  return null;
}

function App() {
  const [products, setProducts] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [cart, setCart] = useStored('nova-cart', []);
  const [user, setUser] = useState(null);
  const [userAuthLoading, setUserAuthLoading] = useState(true);
  const [wishIds, setWishIds] = useState([]);
  const [drawer, setDrawer] = useState(false);
  const [quickProduct, setQuickProduct] = useState(null);
  const [loginPrompt, setLoginPrompt] = useState('');
  const [toast, setToast] = useState('');

  const notify = useCallback(message => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const refresh = useCallback(
    () =>
      api('/products')
        .then(d => { setProducts(d); setLoadError(''); })
        .catch(e => setLoadError(e.message)),
    []
  );

  // Live catalog polling so admin stock changes appear automatically on the storefront
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 10000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [refresh]);

  // Sync authenticated user's persisted wishlist & cart from backend
  const syncUserData = useCallback(
    async activeUser => {
      if (!activeUser) {
        setWishIds([]);
        return;
      }
      try {
        const w = await api('/user/wishlist');
        setWishIds(w.ids || []);
      } catch {}
      try {
        const localCart = JSON.parse(localStorage.getItem('nova-cart') || '[]');
        const remote = await api('/user/cart');
        if (remote.items?.length) setCart(remote.items);
        else if (Array.isArray(localCart) && localCart.length) {
          // Import a one-time local cart only when this account has no saved cart.
          const imported = await send('/user/cart', 'PUT', { items: localCart, merge: false });
          setCart(imported.items || []);
        } else setCart([]);
      } catch {}
    },
    [setCart]
  );

  // Restore independent customer session on load
  useEffect(() => {
    api('/auth/user/me')
      .then(d => {
        setUser(d.user);
        return syncUserData(d.user);
      })
      .catch(() => {
        setUser(null);
        setWishIds([]);
      })
      .finally(() => setUserAuthLoading(false));
  }, []);

  // Persist cart changes to backend when user is logged in
  useEffect(() => {
    if (!user) return;
    send('/user/cart', 'PUT', { items: cart, merge: false }).catch(() => {});
  }, [cart, user?.id]);

  async function addCart(product, colour, size, quantity) {
    if (!user) {
      setLoginPrompt('Sign in with your email OTP before adding items to your cart. Your selected product and colour will stay on this page.');
      return false;
    }
    const next = cart.map(c => ({ ...c }));
    const row = next.find(c => c.productId === product.id && c.colour === colour && c.size === size);
    if (row) row.quantity += quantity;
    else next.push({ productId: product.id, colour, size, quantity });
    try {
      await send('/cart/quote', 'POST', { items: next });
      setCart(next);
      setDrawer(true);
      notify(`Added ${product.name} to bag`);
      return true;
    } catch (e) {
      notify(e.message);
      refresh();
      return false;
    }
  }

  async function toggleWish(productId) {
    if (!user) {
      setLoginPrompt('Sign in with your email OTP to save items to your personal wishlist.');
      return;
    }
    try {
      const res = await send('/user/wishlist', 'POST', { productId, action: 'toggle' });
      setWishIds(res.ids || []);
      notify(res.added ? 'Saved to your wishlist' : 'Removed from wishlist');
    } catch (e) {
      notify(e.message);
    }
  }

  async function logoutUser() {
    await send('/auth/user/logout', 'POST', {}).catch(() => {});
    localStorage.removeItem(USER_TOKEN_KEY);
    setUser(null);
    setWishIds([]);
    notify('Signed out of your customer account.');
  }

  const ctx = {
    products,
    refresh,
    cart,
    setCart,
    user,
    setUser,
    userAuthLoading,
    syncUserData,
    logoutUser,
    wishIds,
    toggleWish,
    drawer,
    setDrawer,
    setQuickProduct,
    openLogin: msg => setLoginPrompt(msg || 'Sign in with your email OTP.'),
    notify,
    addCart
  };

  return (
    <AppContext.Provider value={ctx}>
      <ScrollTop />
      <Routes>
        {/* Completely independent Admin Portal & Routing */}
        <Route path="/admin/*" element={<ErrorBoundary><AdminDashboard /></ErrorBoundary>} />

        {/* Storefront & Customer Dashboard Routing */}
        <Route
          path="/*"
          element={
            <>
              <Header />
              {loadError && <div className="error-banner" style={{ margin: '12px 2.5%' }}>API unavailable: {loadError}. Make sure the backend is running.</div>}
              <ErrorBoundary>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/collection" element={<Collection />} />
                  <Route path="/product/:id" element={<Product />} />
                  <Route path="/checkout" element={<Checkout />} />
                  <Route path="/wishlist" element={<WishlistView />} />
                  <Route path="/result/:id" element={<OrderResult />} />
                  <Route path="/user/*" element={<UserDashboard />} />
                  <Route
                    path="*"
                    element={
                      <main className="page">
                        <div className="empty">
                          <h1>Page not found</h1>
                          <Link className="primary" to="/">Return to home</Link>
                        </div>
                      </main>
                    }
                  />
                </Routes>
              </ErrorBoundary>
              <Footer />
              <CartDrawer />
            </>
          }
        />
      </Routes>

      {quickProduct && <VariantPickerModal product={quickProduct} onClose={() => setQuickProduct(null)} />}
      {loginPrompt && (
        <Modal title="Customer Sign In" onClose={() => setLoginPrompt('')}>
          <OtpLoginForm subtitle={loginPrompt} onSuccess={() => setLoginPrompt('')} />
        </Modal>
      )}
      {toast && <div role="status" className="toast">{toast}</div>}
    </AppContext.Provider>
  );
}

const rootElement = document.getElementById('root');
const root = window.__novaReactRoot || (window.__novaReactRoot = createRoot(rootElement));
root.render(
  <ErrorBoundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </ErrorBoundary>
);
