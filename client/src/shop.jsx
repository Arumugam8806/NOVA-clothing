import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Heart,
  Rotate3D,
  ShoppingBag,
  ShieldCheck,
  Truck,
  RefreshCcw,
  Sparkles,
  CheckCircle2,
  XCircle,
  Ruler,
  Trash2,
  Lock,
  Search
} from 'lucide-react';
import {
  useShop,
  api,
  send,
  money,
  discountPct,
  totalStock,
  swatchStyle,
  COLOUR_HEX,
  Price,
  Discount,
  StockBadge,
  Modal,
  Empty
} from './shared';

const GarmentView = React.lazy(() => import('./GarmentView'));

const exhibits = [
  {
    name: 'Oversized Khadi Shirt',
    image: '/images/hero.png',
    id: 'nova-1',
    material: 'Organic Khadi Cotton',
    colour: 'Warm Cream',
    price: 6490,
    mrp: 8900,
    description: 'Hand-loomed cotton with dropped architectural shoulders. Tailored for a fluid, all-season drape.'
  },
  {
    name: 'Olive Tailored Blazer',
    image: '/images/collection-image_2.png',
    id: 'nova-2',
    material: 'Wool Blend',
    colour: 'Deep Olive',
    price: 14900,
    mrp: 18900,
    description: 'A sculptural tailored layer with a defined shoulder and a softly structured finish.'
  },
  {
    name: 'Monsoon Trench',
    image: '/images/collection-image_4.png',
    id: 'nova-3',
    material: 'Cotton Twill',
    colour: 'Olive',
    price: 19900,
    mrp: 24900,
    description: 'An architectural longline trench composed for effortless layering across seasons.'
  },
  {
    name: 'Saffron Draped Jacket',
    image: '/images/collection-image_6.png',
    id: 'nova-5',
    material: 'Handwoven Silk',
    colour: 'Saffron',
    price: 17400,
    mrp: 21500,
    description: 'A luminous draped silhouette with handwoven texture and a sculptural collar.'
  }
];

function imageForColour(product, colour) {
  const variant = (product?.variants || []).find(item => item.colour === colour);
  return variant?.image || product?.colourImages?.[colour] || product?.image || '/images/hero.png';
}
export function VariantPickerModal({ product, onClose, title = 'Select colour & size' }) {
  const { addCart } = useShop();
  const colours = [...new Set((product?.variants || []).map(v => v.colour))];
  const [colour, setColour] = useState(colours[0] || '');
  const sizes = [...new Set((product?.variants || []).filter(v => v.colour === colour).map(v => v.size))];
  const firstInStock = (product?.variants || []).find(v => v.colour === colour && v.stock > 0)?.size || sizes[0] || '';
  const [size, setSize] = useState(firstInStock);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const avail = (product?.variants || []).find(v => v.colour === colour && v.stock > 0)?.size || sizes[0] || '';
    if (!sizes.includes(size)) setSize(avail);
    setQty(1);
  }, [colour]);

  const variant = (product?.variants || []).find(v => v.colour === colour && v.size === size);
  const stock = variant?.stock || 0;

  async function confirm() {
    if (!stock) return;
    const ok = await addCart(product, colour, size, qty);
    if (ok) onClose();
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="cart-row" style={{ borderTop: 0, paddingTop: 0 }}>
        <img src={imageForColour(product, colour)} alt={product.name} />
        <div className="cart-row-body">
          <h3>{product.name}</h3>
          <Price product={product} />
          <div style={{ marginTop: 6 }}>
            <StockBadge stock={stock} />
          </div>
        </div>
      </div>
      <div className="form-stack" style={{ marginTop: 14 }}>
        <div>
          <span className="eyebrow">Colour: {colour}</span>
          <div className="choices" style={{ marginTop: 8 }}>
            {colours.map(c => (
              <button type="button" key={c} className={c === colour ? 'chosen' : ''} onClick={() => setColour(c)}>
                <span className="swatch-dot" style={swatchStyle(c)} /> {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="eyebrow">Size: {size}</span>
          <div className="choices" style={{ marginTop: 8 }}>
            {sizes.map(s => {
              const st = product.variants.find(v => v.colour === colour && v.size === s)?.stock || 0;
              return (
                <button type="button" key={s} className={`${s === size ? 'chosen' : ''} ${st === 0 ? 'oos' : ''}`} onClick={() => { setSize(s); setQty(1); }}>
                  {s}
                </button>
              );
            })}
          </div>
        </div>
        <div className="split">
          <span className="eyebrow">Quantity</span>
          <div className="stepper">
            <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))}>-</button>
            <span>{qty}</span>
            <button type="button" onClick={() => setQty(q => Math.min(Math.max(1, stock), q + 1))}>+</button>
          </div>
        </div>
        <button className="primary" disabled={!stock} onClick={confirm}>
          <ShoppingBag size={16} /> {stock ? `Add to bag · ${money(product.price * qty)}` : 'Out of stock'}
        </button>
      </div>
    </Modal>
  );
}

export function ProductCard({ product: p }) {
  const { wishIds, toggleWish, setQuickProduct } = useShop();
  const saved = wishIds.includes(p.id);
  const stock = totalStock(p);
  const colours = [...new Set((p.variants || []).map(v => v.colour))];
  const baseColour = colours[0] || '';

  const [previewColour, setPreviewColour] = useState(baseColour);
  const sizes = [...new Set((p.variants || []).map(v => v.size))];

  return (
    <article className="product-card">
      <div className="card-stage">
        <Link to={`/product/${p.id}`} className="card-image">
          <img loading="lazy" src={imageForColour(p, previewColour)} alt={p.name} onError={e => { e.currentTarget.src = '/images/hero.png'; }} />
        </Link>
        <div className="card-tag">
          <Discount product={p} />
        </div>
        <button
          type="button"
          className={`wish-button ${saved ? 'selected' : ''}`}
          aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
          onClick={() => toggleWish(p.id)}
        >
          <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          className="card-quick-add"
          disabled={stock <= 0}
          onClick={() => setQuickProduct(p)}
        >
          <ShoppingBag size={14} /> {stock > 0 ? 'Quick add' : 'Out of stock'}
        </button>
      </div>
      <div className="card-meta">
        <div className="split">
          <span className="eyebrow">{p.subCategory || p.category}</span>
          <StockBadge stock={stock} />
        </div>
        <Link to={`/product/${p.id}`}>
          <h3>{p.name}</h3>
        </Link>
        <Price product={p} />
        <div className="card-foot">
          <div className="swatch-row card-swatches" aria-label={`Choose colour for ${p.name}`}>
            {colours.slice(0, 4).map(c => <button type="button" key={c} className={`swatch-choice ${previewColour === c ? 'selected' : ''}`} title={c} aria-label={`Show ${p.name} in ${c}`} aria-pressed={previewColour === c} style={swatchStyle(c)} onClick={() => setPreviewColour(c)} />)}
            {colours.length > 4 && <span className="swatch-more">+{colours.length - 4}</span>}
          </div>
          <span className="mono" style={{ fontSize: 10.5, opacity: 0.72 }}>
            {sizes.slice(0, 4).join('·')}{sizes.length > 4 ? '+' : ''}
          </span>
        </div>
      </div>
    </article>
  );
}

function OpeningIntro() {
  const [show, setShow] = useState(false);
  const layer = useRef(null);
  useEffect(() => {
    try { if (sessionStorage.getItem('nova-rail-intro-seen')) return; sessionStorage.setItem('nova-rail-intro-seen', '1'); } catch { /* play the intro when storage is blocked */ }
    setShow(true);
  }, []);
  useEffect(() => {
    if (!show || !layer.current) return undefined;
    const node = layer.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setShow(false); return undefined; }
    const timeline = gsap.timeline({ onComplete: () => setShow(false) });
    timeline.fromTo(node.querySelector('.intro-name'), { autoAlpha: 0, y: 28, rotateX: -65, scale: .72 }, { autoAlpha: 1, y: 0, rotateX: 0, scale: 1, duration: .75, ease: 'power4.out' })
      .to(node.querySelector('.intro-ring'), { scale: 1.65, rotate: 120, duration: .8, ease: 'power2.inOut' }, '-=.52')
      .to(node, { clipPath: 'inset(0 0 100% 0)', duration: .8, ease: 'power4.inOut' }, '+=.12');
    return () => timeline.kill();
  }, [show]);
  return show ? <div ref={layer} className="nova-opening" aria-label="NOVA Clothings opening"><span className="intro-ring"/><strong className="intro-name">NOVA <i>CLOTHINGS</i></strong><small>NOVA / NEW SEASON</small></div> : null;
}

function ThreeDOrbitHero({ products }) {
  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const frameRef = useRef(0);
  const angleRef = useRef(0);
  const targetAngleRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const tiltRef = useRef({ x: 0, y: 0 });
  const pausedRef = useRef(false);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const activeRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const items = useMemo(() => {
    const definitions = [
      { name: 'Outerwear', category: 'Formals', pick: 0 },
      { name: 'T-Shirts', category: 'T-Shirts', pick: 0 },
      { name: 'Everyday shirts', category: 'Shirts', pick: 0 },
      { name: 'Kurtis', category: 'Kurtis', pick: 0 },
      { name: 'Longline layers', category: 'Formals', pick: 1 },
      { name: 'Jackets', category: 'Leather Jackets', pick: 0 },
      { name: 'Jutti', category: 'Jutti', pick: 0 },
      { name: 'Sarees', category: 'Sarees', pick: 0 }
    ];
    return definitions.map((entry, index) => {
      const candidates = products.filter(product => product.category === entry.category);
      const product = candidates[entry.pick] || candidates[0] || products[index % Math.max(1, products.length)];
      return product ? { ...entry, image: product.image || '/images/hero.png', href: `/product/${product.id}`, product } : null;
    }).filter(Boolean);
  }, [products]);
  const step = 360 / Math.max(1, items.length);
  const move = direction => { targetAngleRef.current -= direction * step; };
  useEffect(() => {
    const stage = stageRef.current;
    const world = worldRef.current;
    if (!stage || !world || !items.length) return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = [...world.querySelectorAll('.nova-orbit-card')];
    const floor = world.querySelector('.nova-floor');
    let last = performance.now();
    const frame = now => {
      const dt = Math.min(50, now - last);
      last = now;
      const width = stage.clientWidth;
      const cardWidth = Math.min(260, Math.max(130, width * .36));
      const radius = Math.min(1.55 * cardWidth, width * .44);
      if (!reduced && !pausedRef.current && !dragRef.current) targetAngleRef.current += dt * .006;
      if (reduced) {
        angleRef.current = targetAngleRef.current;
        tiltRef.current.x = 0;
        tiltRef.current.y = 0;
      } else {
        angleRef.current += (targetAngleRef.current - angleRef.current) * .08;
        tiltRef.current.x += (pointerRef.current.x - tiltRef.current.x) * .06;
        tiltRef.current.y += (pointerRef.current.y - tiltRef.current.y) * .06;
      }
      world.style.transform = `translate3d(-50%,-50%,${-radius}px) rotateX(${-11 + tiltRef.current.y * 4}deg) rotateY(${tiltRef.current.x * 6}deg)`;
      if (floor) { floor.style.setProperty('--floor-size', `${Math.min(width * .9, radius * 2.3)}px`); floor.style.setProperty('--card-width', `${cardWidth}px`); }
      cards.forEach((card, index) => {
        const a = (index * step + angleRef.current) * Math.PI / 180;
        const sine = Math.sin(a), cosine = Math.cos(a), depth = (cosine + 1) / 2;
        card.style.setProperty('--card-w', `${cardWidth}px`);
        card.style.transform = `translate(-50%,-50%) translate3d(${sine * radius}px,0,${cosine * radius}px) rotateY(${sine * 28}deg)`;
        card.style.opacity = String(.35 + .65 * depth);
        card.style.filter = `brightness(${.62 + .38 * depth})`;
      });
      const nearest = ((Math.round(-angleRef.current / step) % items.length) + items.length) % items.length;
      if (activeRef.current !== nearest) { activeRef.current = nearest; setActiveIndex(nearest); }
      frameRef.current = window.requestAnimationFrame(frame);
    };
    frameRef.current = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(frameRef.current);
  }, [items.length, step]);
  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.target.closest('.nova-nav')) return;
    dragRef.current = { id: event.pointerId, x: event.clientX, angle: targetAngleRef.current, moved: false };
    pausedRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
  }
  function pointerMove(event) {
    const stage = stageRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    pointerRef.current = { x: ((event.clientX - bounds.left) / bounds.width - .5) * 2, y: ((event.clientY - bounds.top) / bounds.height - .5) * 2 };
    if (dragRef.current && dragRef.current.id === event.pointerId) {
      const delta = event.clientX - dragRef.current.x;
      if (Math.abs(delta) > 5) dragRef.current.moved = true;
      targetAngleRef.current = dragRef.current.angle + delta * .48;
    }
  }
  function pointerUp(event) {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    const didDrag = dragRef.current.moved;
    dragRef.current = null;
    setDragging(false);
    targetAngleRef.current = Math.round(targetAngleRef.current / step) * step;
    if (didDrag) { suppressClickRef.current = true; window.setTimeout(() => { suppressClickRef.current = false; }, 350); }
  }
  function onCardClick(event) {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  }
  function onStageKeyDown(event) {
    if (event.target.closest('a')) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
  }
  return <section className="nova-orbit-hero snap-section" aria-label="NOVA new season orbit">
    <div className="nova-ghost" aria-hidden="true">NOVA</div>
    <div className="nova-copy">
      <div className="nova-eyebrow">NOVA CLOTHINGS / NEW SEASON</div>
      <h1>Step into the NOVA orbit</h1>
      <p>Everyday pieces with a sharper edge. Spin the rack and find your next favourite.</p>
      <div className="nova-btns"><Link to="/collection?sort=latest">Shop new arrivals</Link><Link to="/collection">Explore collections</Link></div>
    </div>
    <div className={`nova-stage ${dragging ? 'drag' : ''}`} ref={stageRef} tabIndex={0} aria-label="Drag the product orbit to spin it" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onPointerEnter={() => { pausedRef.current = true; }} onPointerLeave={() => { if (!dragRef.current) { pausedRef.current = false; pointerRef.current = { x: 0, y: 0 }; } }} onKeyDown={onStageKeyDown}>
      <div className="nova-world" ref={worldRef}><div className="nova-floor" aria-hidden="true"/><div className="nova-ring">{items.map((item, index) => <Link key={`${item.name}-${item.product.id}`} to={item.href} className="nova-orbit-card" aria-label={`Shop ${item.name}`} aria-current={index === activeIndex ? 'true' : undefined} onClick={onCardClick}>
        <img src={item.image} alt={item.product.name} draggable="false" loading={index < 5 ? 'eager' : 'lazy'} onError={event => { event.currentTarget.src = '/images/hero.png'; }}/><span>{item.name}<ArrowUpRight size={15}/></span>
      </Link>)}</div></div>
      <div className="nova-hint">DRAG TO SPIN · PAUSE WITH POINTER · {String(activeIndex + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</div>
      <div className="nova-nav"><button type="button" onClick={() => move(-1)} aria-label="Previous product">←</button><button type="button" onClick={() => move(1)} aria-label="Next product">→</button></div>
    </div>
  </section>;
}
function useCampaignMotion(root) {
  useEffect(() => {
    if (!root.current) return undefined;
    gsap.registerPlugin(ScrollTrigger);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      const sections = gsap.utils.toArray('.snap-section');
      if (!reduceMotion) {
        sections.slice(1).forEach((section, sectionIndex) => {
          const heading = section.querySelector('[data-reveal]');
          const rest = [...section.querySelectorAll('[data-reveal]')].slice(1);
          const transitions = [
            { heading: { x: -60, autoAlpha: 0, clipPath: 'inset(0 0 0 12%)' }, rest: { y: 48, rotateZ: -1.5, autoAlpha: 0 } },
            { heading: { x: 55, autoAlpha: 0, rotateY: -9 }, rest: { x: 52, autoAlpha: 0, scale: .96 } },
            { heading: { y: 45, autoAlpha: 0, clipPath: 'inset(12% 0 0)' }, rest: { y: 54, autoAlpha: 0, rotateZ: 1.2 } },
            { heading: { x: -45, autoAlpha: 0 }, rest: { y: 42, autoAlpha: 0, scale: .94 } },
            { heading: { y: 58, autoAlpha: 0, rotateX: -8 }, rest: { y: 28, autoAlpha: 0, scaleX: .92 } }
          ];
          const transition = transitions[sectionIndex % transitions.length];
          if (heading) gsap.fromTo(heading, transition.heading, { x: 0, y: 0, autoAlpha: 1, rotateX: 0, rotateY: 0, rotateZ: 0, clipPath: 'inset(0 0 0 0)', duration: 1.05, ease: 'power4.out', scrollTrigger: { trigger: section, start: 'top 72%', once: true } });
          if (rest.length) gsap.fromTo(rest, transition.rest, { x: 0, y: 0, autoAlpha: 1, rotateZ: 0, scale: 1, scaleX: 1, duration: 1.05, stagger: .1, ease: 'power4.out', scrollTrigger: { trigger: section, start: 'top 72%', once: true } });
        });
      }
      const maxScroll = () => Math.max(1, root.current.scrollHeight - window.innerHeight);
      const points = () => sections.map(section => (section.offsetTop - root.current.offsetTop) / maxScroll());
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom bottom',
        invalidateOnRefresh: true,
        snap: reduceMotion ? false : { snapTo: value => { const stops = points(); return stops.reduce((best, point) => Math.abs(point - value) < Math.abs(best - value) ? point : best, stops[0] || 0); }, delay: .08, duration: { min: .22, max: .65 }, ease: 'power3.inOut', inertia: false }
      });
    }, root);
    return () => ctx.revert();
  }, [root]);
}

export function Home() {
  const { products } = useShop();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const root = useRef(null);
  const [fanActive, setFanActive] = useState(-1);
  const [fanCardWidth, setFanCardWidth] = useState(() => Math.min(360, Math.max(160, window.innerWidth * .19)));
  useEffect(() => { const resize = () => setFanCardWidth(Math.min(360, Math.max(160, window.innerWidth * .19))); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize); }, []);
  useCampaignMotion(root);
  const popular = useMemo(() => {
    const marked = products.filter(p => p.featured);
    const picks = marked.length >= 8 ? marked : [...products].sort((a, b) => discountPct(b) - discountPct(a));
    return picks.slice(0, 6);
  }, [products]);
  const trending = useMemo(() => [...products].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 8), [products]);
  const itemSearches = [
    { label: 'Kurtis', query: 'kurtis' }, { label: 'Shirts', query: 'shirts' }, { label: 'Jeans', query: 'jeans' },
    { label: 'T-Shirts', query: 't-shirts' }, { label: 'Baggy Pants', query: 'baggy pants' }, { label: 'Formals', query: 'formals' },
    { label: 'Leather Jackets', query: 'leather jackets' }, { label: 'Jutti', query: 'jutti' }, { label: 'Sarees', query: 'sarees' }
  ];
  const fanCategories = ['Kurtis', 'Shirts', 'Jeans', 'T-Shirts', 'Baggy Pants', 'Formals', 'Leather Jackets'];
  const fanCards = fanCategories.map((category, index) => { const product = products.find(item => item.category === category); return { category, product, image: product?.image || '/images/hero.png', alt: product?.name || (category + ' from NOVA'), index }; }).filter(card => card.product);
  const itemTiles = itemSearches.map(item => ({
    ...item,
    product: products.find(p => `${p.subCategory || ''} ${p.name}`.toLowerCase().includes(item.query))
  })).filter(item => item.product);
  const boardDefinitions = [
    ['EVERYDAY & NEW ARRIVALS','FRESH OFF THE RACK','New in, already loved','The latest drops, ready to wear.',['Shirts','Kurtis']],
    ['EVERYDAY & NEW ARRIVALS','EVERYDAY ESSENTIALS','Your repeat-wear rotation','Easy pieces you’ll reach for first.',['T-Shirts','Shirts']],
    ['EVERYDAY & NEW ARRIVALS','JUST LANDED','Meet your next favourite','New styles added this week.',['Kurtis','Sarees']],
    ['EVERYDAY & NEW ARRIVALS','DAILY UNIFORM','Get dressed in two minutes','Simple picks that always work.',['Formals','T-Shirts']],
    ['EVERYDAY & NEW ARRIVALS','UNDER ₹999','Small spend, sharp fit','Good style that goes easy on the wallet.',['T-Shirts','Jutti'],false,999],
    ['EVERYDAY & NEW ARRIVALS','WARDROBE BASICS','Start with the good stuff','Tees, shirts and denim done right.',['Jeans','Shirts']],
    ['TRENDING','MOST WANTED','Everyone’s eyeing these','The pieces moving fastest right now.',['Jeans','Leather Jackets']],
    ['TRENDING','ON REPEAT','Bought, worn, bought again','Styles our customers come back for.',['T-Shirts','Baggy Pants']],
    ['TRENDING','THE STYLE RADAR','What’s up next','Get ahead of the trend.',['Baggy Pants','Kurtis']],
    ['TRENDING','SCROLL STOPPERS','Looks that turn heads','Bold picks for louder days.',['Leather Jackets','T-Shirts']],
    ['TRENDING','THE NOVA EDIT','Handpicked, not random','Our favourites of the season.',['Formals','Kurtis']],
    ['TRENDING','COLOUR CRUSH','Shades having a moment','Brighten up your rotation.',['Sarees','Shirts']],
    ['OFFERS','PRICE DROP','Same style, lighter bill','Marked-down picks worth grabbing.',['T-Shirts','Jeans'],true],
    ['OFFERS','UP TO 50% OFF','Steals with standards','Big savings on styles you’ll keep.',['Kurtis','Shirts'],true],
    ['OFFERS','LAST FEW LEFT','Now or never','Limited sizes, going soon.',['Leather Jackets','Formals'],true],
    ['OFFERS','BUY MORE, SAVE MORE','Double up your drip','Pair your picks and pay less.',['T-Shirts','Baggy Pants'],true],
    ['OFFERS','WEEKEND DEALS','Two days, better prices','Offers that leave on Monday.',['Jeans','Jutti'],true],
    ['OFFERS','END OF SEASON','The final call','Clearance finds before they’re gone.',['Sarees','Kurtis'],true],
    ['OCCASIONS','OFFICE HOURS','Sharp from 9 to 5','Smart fits that stay comfortable.',['Formals','Shirts']],
    ['OCCASIONS','WEEKEND MODE','Off duty, on point','Relaxed looks for slow days.',['Jeans','T-Shirts']],
    ['OCCASIONS','CAMPUS FITS','First bench or last','Easy outfits for college days.',['T-Shirts','Baggy Pants']],
    ['OCCASIONS','FESTIVE EDIT','Dressed for the celebration','Ethnic picks for every get-together.',['Sarees','Kurtis']],
    ['OCCASIONS','DATE NIGHT','Make the second glance count','Looks with a little extra.',['Leather Jackets','Formals']],
    ['OCCASIONS','VACATION READY','Pack light, look great','Breezy pieces for your next trip.',['Kurtis','Jutti']]
  ];
  const campaignBoards = boardDefinitions.map(([group, label, title, copy, categories, offer, maxPrice], index) => {
    const tiles = categories.flatMap(category => {
      const matches = products.filter(product => product.category === category);
      const offset = Math.max(0, Math.min(index % 3, matches.length - 2));
      return matches.slice(offset, offset + 2).map(product => ({ category, product }));
    });
    for (const product of products) {
      if (tiles.length >= 4) break;
      if (!tiles.some(tile => tile.product.id === product.id)) tiles.push({ category: product.category, product });
    }
    const params = new URLSearchParams({ category: categories[0], ...(offer ? { offers: '1', sort: 'discount' } : {}), ...(maxPrice ? { max: String(maxPrice) } : {}) });
    return { group, label, title, copy, categories, offer, maxPrice, tiles: tiles.slice(0, 4), href: `/collection?${params.toString()}` };
  });  function submitSearch(event) {
    event.preventDefault();
    if (query.trim()) navigate(`/collection?q=${encodeURIComponent(query.trim())}`);
  }
  return (
    <main className="campaign-home" ref={root}>
      <ThreeDOrbitHero products={products} />
      <section className="orbit-offers snap-section" id="nova-offers">
        <div className="orbit-offers-head" data-reveal><div><span className="campaign-index">AFTER THE ORBIT / SHOP THE HOOKS</span><h2>Good style.<br/><em>Good timing.</em></h2></div><p>Quick little reasons to find your next favourite. Pick a mood and jump straight into the edit.</p></div>
        <div className="campaign-board-rail" aria-label="Shop NOVA clothing edits">{campaignBoards.map((board, index) => <article className={`campaign-board campaign-board-${index % 4}`} key={board.label} data-reveal>
          <span className="campaign-board-group">{board.group}</span>
          <Link className="campaign-board-heading" to={board.href}><span>{board.label}</span><strong>{board.title}</strong><small>{board.copy}</small><i><ArrowUpRight size={16}/></i></Link>
          <div className="campaign-board-tiles">{board.tiles.map((tile, tileIndex) => <Link className="campaign-board-tile" to={`/collection?category=${encodeURIComponent(tile.category)}${board.offer ? '&offers=1&sort=discount' : ''}${board.maxPrice ? `&max=${board.maxPrice}` : ''}`} key={`${tile.product.id}-${tileIndex}`}><img src={tile.product.image || '/images/hero.png'} alt={tile.product.name} loading="lazy" onError={event => { event.currentTarget.src = '/images/hero.png'; }}/><span>{tile.category}</span></Link>)}</div>
          <Link className="campaign-board-shop" to={board.href}>Shop this edit <ArrowUpRight size={14}/></Link>
        </article>)}</div>
      </section>      <section className="campaign-categories snap-section">
        <div className="campaign-category-title" data-reveal><span className="campaign-index">02 / FIND YOUR FREQUENCY</span><h2>Follow<br/><em>the feeling.</em></h2><p>Choose a direction. Find the pieces that feel like you.</p><Link className="campaign-link" to="/collection">View all {products.length} pieces <ArrowUpRight size={17}/></Link></div>
        <div className="fan-deck-wrap">
          <div className="fan-deck" onPointerMove={event => { if (window.innerWidth < 768) return; const rect = event.currentTarget.getBoundingClientRect(); const step = fanCardWidth * .55; const index = Math.round((event.clientX - rect.left - rect.width / 2) / step) + 3; setFanActive(Math.max(0, Math.min(fanCards.length - 1, index))); }} onPointerLeave={() => setFanActive(-1)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFanActive(-1); }} aria-label="Explore clothing categories">
            <div className="fan-deck-heading" data-reveal><span>THE NOVA EDIT</span><h3>Find your<br/><em>own frequency.</em></h3></div>
            <div className="fan-deck-stage">{fanCards.map((card, index) => { const offset = index - 3; const distance = Math.abs(index - fanActive); const push = fanActive < 0 || index === fanActive ? 0 : Math.sign(index - fanActive) * (distance === 1 ? 18 : distance === 2 ? 9 : 4); const absOffset = Math.abs(offset); const y = [0, .06, .24, .52][absOffset] * fanCardWidth; return <Link key={card.category} className={`fan-card ${fanActive === index ? 'is-active' : ''}`} to={`/collection?category=${encodeURIComponent(card.category)}`} style={{ '--fan-x': `${offset * 55}%`, '--fan-y': `${y}px`, '--fan-rotation': `${offset * 7}deg`, '--fan-z': 10 - absOffset, '--fan-push': `${push}%`, '--fan-lift': `${fanCardWidth * .12}px` }} onFocus={() => setFanActive(index)} onPointerDown={() => setFanActive(index)} aria-label={`Shop ${card.category}`}>
              <span className="fan-card-visual"><img src={card.image} alt={card.alt} loading="lazy" onError={e => { e.currentTarget.src = '/images/hero.png'; }}/><span className="fan-card-label"><small>0{index + 1} / NOVA</small><strong>{card.category}</strong><ArrowUpRight size={18}/></span></span>
            </Link>; })}</div>
            <p className="fan-deck-hint">HOVER OR FOCUS A CARD · SWIPE TO EXPLORE</p>
          </div>
        </div>
      </section>
    </main>
  );
}

const PAGE_SIZE = 24;
export function Collection() {
  const { products } = useShop();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);

  const category = params.get('category') || '';
  const sort = params.get('sort') || 'latest';
  const min = params.get('min') || '';
  const max = params.get('max') || '';
  const q = params.get('q') || '';
  const offersOnly = params.get('offers') === '1';

  useEffect(() => {
    setPage(1);
  }, [category, sort, min, max, q, offersOnly]);

  function change(k, v) {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products
      .filter(p => {
        if (category && p.category !== category) return false;
        if (offersOnly && p.mrp <= p.price) return false;
        if (min && p.price < Number(min)) return false;
        if (max && p.price > Number(max)) return false;
        if (needle) {
          const hay = `${p.name} ${p.category} ${p.subCategory || ''} ${p.material || ''} ${p.description || ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'low') return a.price - b.price;
        if (sort === 'high') return b.price - a.price;
        if (sort === 'discount') return discountPct(b) - discountPct(a);
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
  }, [products, category, offersOnly, min, max, q, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="page collection-page">
      <div className="page-heading">
        <span className="eyebrow">NOVA / Catalog</span>
        <h1>{q ? `Search results for “${q}”` : offersOnly ? 'Offers & Deals' : category || 'Shop all styles'}</h1>
        <p>Browse the clothing edit by style, with colour and size options on each product.</p>
      </div>
      <div className="catalog-toolbar catalog-toolbar-search">
        <input aria-label="Search products" placeholder="Search products, styles, materials…" value={q} onChange={e => change('q', e.target.value)} />
        <span className="mono catalog-count">Showing {paged.length} of {filtered.length}</span>
        <label className="catalog-sort"><span className="eyebrow">Sort by</span><select value={sort} onChange={e => change('sort', e.target.value)}>
          <option value="latest">Latest arrivals</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="discount">Biggest discount</option>
        </select></label>
      </div>
      {paged.length ? <>
        <div className="product-grid">{paged.map(p => <ProductCard key={p.id} product={p} />)}</div>
        {totalPages > 1 && <div className="pagination">
          <button type="button" disabled={page <= 1} onClick={() => { setPage(p => p - 1); window.scrollTo(0, 0); }}>Prev</button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => <button key={n} type="button" className={page === n ? 'active' : ''} onClick={() => { setPage(n); window.scrollTo(0, 0); }}>{n}</button>)}
          <button type="button" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); window.scrollTo(0, 0); }}>Next</button>
        </div>}
      </> : <Empty title="No matching products"><p>Try another search term or browse all styles.</p><button className="primary" onClick={() => setParams({})}>See all products</button></Empty>}
    </main>
  );
}
export function Product() {
  const { id } = useParams();
  const { products, addCart, wishIds, toggleWish } = useShop();
  const p = products.find(x => x.id === id);

  const [colour, setColour] = useState('');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [modal, setModal] = useState('');

  useEffect(() => {
    if (!p) return;
    const firstAvail = p.variants.find(v => v.stock > 0) || p.variants[0];
    setColour(firstAvail?.colour || '');
    setSize(firstAvail?.size || '');
    setQty(1);
    setActiveImg(0);
  }, [id, p?.id]);

  if (!p) {
    return (
      <main className="page">
        <Empty title="Product unavailable">
          <p>This item may have been discontinued or removed.</p>
          <Link className="primary" to="/collection">Back to collection</Link>
        </Empty>
      </main>
    );
  }

  const gallery = (Array.isArray(p.images) && p.images.length ? p.images : [p.image]).filter(Boolean);
  const colours = [...new Set(p.variants.map(v => v.colour))];
  const baseColour = p.variants[0]?.colour || colours[0] || '';

  const displayName = baseColour && colour !== baseColour
    ? p.name.replace(new RegExp(baseColour.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), colour)
    : p.name;
  const sizes = [...new Set(p.variants.filter(v => v.colour === colour).map(v => v.size))];
  const stock = p.variants.find(v => v.colour === colour && v.size === size)?.stock || 0;
  const saved = wishIds.includes(p.id);
  const related = products.filter(x => x.id !== p.id && x.category === p.category).slice(0, 4);
  const gstOn = p.gstEnabled !== false && Number(p.gst || 0) > 0;

  return (
    <main className="page product-page">
      <div className="breadcrumb">
        <Link to="/">Home</Link> / <Link to={`/collection?category=${encodeURIComponent(p.category)}`}>{p.category}</Link> / <span>{p.name}</span>
      </div>

      <div className="detail-grid">
        <div className="detail-gallery">
          <div className="detail-photo">
            <img src={activeImg === 0 ? imageForColour(p, colour) : gallery[activeImg]} alt={displayName} onError={e => { e.currentTarget.src = '/images/hero.png'; }} />
          </div>
          {gallery.length > 1 && (
            <div className="thumb-row">
              {gallery.map((src, i) => (
                <button key={src + i} type="button" className={`thumb-btn ${i === activeImg ? 'active' : ''}`} onClick={() => setActiveImg(i)}>
                  <img src={src} alt={`${p.name} view ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="detail-info">
          <div className="split">
            <span className="eyebrow">{p.category} · {p.subCategory || 'Collection'}</span>
            <Discount product={p} />
          </div>
          <h1>{displayName}</h1>

          <div className="detail-price-box">
            <Price product={p} />
            <span className="gst-pill">GST: {gstOn ? `Yes · ${p.gst}%` : 'No'}</span>
          </div>

          <p>{p.description}</p>

          <div className="specs">
            <div className="split"><span className="eyebrow">Material</span><span>{p.material || 'Textile'}</span></div>
            <div className="split"><span className="eyebrow">Product ID</span><span className="mono">{p.id}</span></div>
            <div className="split"><span className="eyebrow">GST Applicable</span><span>{gstOn ? `Yes (${p.gst}%)` : 'No'}</span></div>
          </div>

          <div>
            <span className="eyebrow">Colour: {colour}</span>
            <div className="choices" style={{ marginTop: 8 }}>
              {colours.map(c => (
                <button
                  type="button"
                  key={c}
                  className={c === colour ? 'chosen' : ''}
                  onClick={() => {
                    setColour(c);
                    setActiveImg(0);
                    const nextSize = p.variants.find(v => v.colour === c && v.stock > 0)?.size || p.variants.find(v => v.colour === c)?.size || '';
                    setSize(nextSize);
                    setQty(1);
                  }}
                >
                  <span className="swatch-dot" style={swatchStyle(c)} /> {c}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="eyebrow">Size: {size}</span>
            <div className="choices" style={{ marginTop: 8 }}>
              {sizes.map(s => {
                const st = p.variants.find(v => v.colour === colour && v.size === s)?.stock || 0;
                return (
                  <button
                    type="button"
                    key={s}
                    className={`${s === size ? 'chosen' : ''} ${st === 0 ? 'oos' : ''}`}
                    onClick={() => { setSize(s); setQty(1); }}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="split">
            <StockBadge stock={stock} />
            <span className="mono" style={{ fontSize: 12 }}>
              {stock > 0 ? `${stock} units available for ${colour} / ${size}` : 'Unavailable in this colour & size'}
            </span>
          </div>

          <div className="qty-row">
            <span className="eyebrow">Quantity</span>
            <div className="stepper">
              <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))} disabled={stock <= 0}>-</button>
              <span>{qty}</span>
              <button type="button" onClick={() => setQty(q => Math.min(Math.max(1, stock), q + 1))} disabled={stock <= 0}>+</button>
            </div>
          </div>

          <button type="button" className="primary" style={{ width: '100%' }} disabled={stock <= 0} onClick={() => addCart(p, colour, size, qty)}>
            <ShoppingBag size={17} /> {stock > 0 ? `Add to bag · ${money(p.price * qty)}` : 'Out of stock'}
          </button>

          <div className="choices">
            <button type="button" className="secondary" onClick={() => toggleWish(p.id)}>
              <Heart size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved in wishlist' : 'Add to wishlist'}
            </button>
            <button type="button" className="secondary" onClick={() => setModal('Size guide')}>
              <Ruler size={15} /> Size guide
            </button>
            {p.category !== 'Jutti' && (
              <button type="button" className="secondary" onClick={() => setModal('3D garment study')}>
                <Rotate3D size={15} /> 3D study
              </button>
            )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section style={{ marginTop: 64 }}>
          <div className="section-heading">
            <div>
              <span className="eyebrow">You may also like</span>
              <h2>Related pieces</h2>
            </div>
            <Link className="text-link" to={`/collection?category=${encodeURIComponent(p.category)}`}>View more <ArrowUpRight size={15} /></Link>
          </div>
          <div className="product-grid">
            {related.map(rp => <ProductCard key={rp.id} product={rp} />)}
          </div>
        </section>
      )}

      {modal && (
        <Modal title={modal} onClose={() => setModal('')}>
          {modal === 'Size guide' ? (
            <>
              <h3>Apparel chest measurements (cm)</h3>
              <table className="size-table">
                <thead><tr><th>Size</th><th>Chest</th><th>Shoulder</th><th>Length</th></tr></thead>
                <tbody>
                  {[['XS', '86-90', '42', '67'], ['S', '91-96', '44', '69'], ['M', '97-102', '46', '71'], ['L', '103-108', '48', '73'], ['XL', '109-114', '50', '75']].map(([s, c, sh, l]) => (
                    <tr key={s}><td><strong>{s}</strong></td><td>{c} cm</td><td>{sh} cm</td><td>{l} cm</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <React.Suspense fallback={<p>Loading 3D view…</p>}><GarmentView /></React.Suspense>
              <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>Drag to rotate. Conceptual procedural garment study.</p>
            </>
          )}
        </Modal>
      )}
    </main>
  );
}

export function WishlistView({ embedded = false }) {
  const { user, openLogin, wishIds, toggleWish, setQuickProduct } = useShop();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadWishlist = () => {
    if (!user) return;
    setLoading(true);
    api('/user/wishlist')
      .then(d => setItems(d.items || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadWishlist();
  }, [user?.id, wishIds.length]);

  if (!user) {
    return (
      <main className={embedded ? '' : 'page'}>
        <Empty title="Sign in to view your wishlist">
          <p>Your wishlist is saved securely to your account so it persists across devices and sessions.</p>
          <button className="primary" onClick={() => openLogin('Sign in to access your personal wishlist.')}>
            <Lock size={15} /> Sign in with Email OTP
          </button>
        </Empty>
      </main>
    );
  }

  const content = (
    <>
      {!embedded && (
        <div className="page-heading">
          <span className="eyebrow">Personal archive</span>
          <h1>My Wishlist ({items.length})</h1>
        </div>
      )}
      {loading && !items.length ? (
        <p>Loading your saved items…</p>
      ) : !items.length ? (
        <Empty title="Your wishlist is empty">
          <p>Save your favourite pieces to quickly revisit or move them to your bag.</p>
          <Link className="primary" to="/collection">Explore collection <ArrowRight size={15} /></Link>
        </Empty>
      ) : (
        <div className="product-grid" style={embedded ? { gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' } : undefined}>
          {items.map(row => {
            const p = row.product;
            const inactive = !row.active || !p;
            return (
              <article key={row.productId} className="product-card">
                <div className="card-stage">
                  {inactive ? (
                    <div className="card-image" style={{ display: 'grid', placeItems: 'center', opacity: 0.5 }}>
                      <img src={p?.image || '/images/hero.png'} alt={p?.name || 'Unavailable'} style={{ opacity: 0.4 }} />
                    </div>
                  ) : (
                    <Link to={`/product/${p.id}`} className="card-image">
                      <img src={p.image} alt={p.name} loading="lazy" />
                    </Link>
                  )}
                  <button
                    type="button"
                    className="wish-button"
                    aria-label="Remove from wishlist"
                    onClick={async () => {
                      await toggleWish(row.productId);
                      loadWishlist();
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="card-meta">
                  <div className="split">
                    <span className="eyebrow">{inactive ? 'Discontinued' : p.category}</span>
                    {inactive ? <span className="stock-pill out">Inactive</span> : <StockBadge stock={row.totalStock} />}
                  </div>
                  <h3>{p?.name || 'Removed product'}</h3>
                  {p && <Price product={p} />}
                  <button
                    type="button"
                    className="primary"
                    style={{ width: '100%', marginTop: 8, padding: '8px 12px' }}
                    disabled={inactive || row.totalStock <= 0}
                    onClick={() => setQuickProduct(p)}
                  >
                    <ShoppingBag size={14} /> {inactive ? 'Unavailable' : row.totalStock <= 0 ? 'Out of stock' : 'Move to bag'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  return embedded ? content : <main className="page">{content}</main>;
}

const blankAddress = { line: '', city: '', state: '', country: 'India', pin: '' };

export function AddressFields({ value, onChange }) {
  return (
    <div className="form-grid">
      {[
        ['line', 'Street address'],
        ['city', 'City'],
        ['state', 'State'],
        ['country', 'Country'],
        ['pin', 'PIN code']
      ].map(([k, l]) => (
        <label key={k} style={k === 'line' ? { gridColumn: '1 / -1' } : undefined}>
          {l}
          <input required value={value?.[k] || ''} onChange={e => onChange({ ...(value || blankAddress), [k]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}

export function Checkout() {
  const { cart, setCart, user, openLogin, refresh, notify } = useShop();
  const navigate = useNavigate();

  const [customer, setCustomer] = useState({
    name: user?.name || '',
    email: user?.email || '',
    mobile: user?.mobile || '',
    shipping: user?.shipping || { ...blankAddress },
    billing: user?.billing || { ...blankAddress },
    gst: user?.gst || { name: '', gstin: '', address: '', state: '' }
  });
  const [same, setSame] = useState(true);
  const [gstOn, setGstOn] = useState(Boolean(user?.gst?.gstin));
  const [quote, setQuote] = useState(null);
  const [stockError, setStockError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(crypto.randomUUID());

  useEffect(() => {
    if (user) {
      setCustomer(c => ({
        ...c,
        name: c.name || user.name || '',
        email: user.email || c.email,
        mobile: c.mobile || user.mobile || '',
        shipping: c.shipping?.line ? c.shipping : user.shipping || { ...blankAddress },
        billing: c.billing?.line ? c.billing : user.billing || { ...blankAddress },
        gst: c.gst?.gstin ? c.gst : user.gst || { name: '', gstin: '', address: '', state: '' }
      }));
    }
  }, [user?.id]);

  // Live stock & server-side price validation on checkout load & periodic refresh
  const checkQuote = () => {
    if (!cart.length) {
      setQuote(null);
      setStockError('');
      return;
    }
    send('/cart/quote', 'POST', { items: cart })
      .then(q => {
        setQuote(q);
        setStockError('');
      })
      .catch(e => {
        setQuote(null);
        setStockError(e.message);
      });
  };

  useEffect(() => {
    checkQuote();
    const t = setInterval(checkQuote, 8000);
    return () => clearInterval(t);
  }, [cart]);

  if (!user) {
    return (
      <main className="page">
        <Empty title="Sign in to continue to checkout">
          <p>The NOVA shopping flow requires an email OTP account before checkout.</p>
          <button type="button" className="primary" onClick={() => openLogin('Sign in with your email OTP to continue checkout.')}>Sign in with Email OTP</button>
          <Link className="secondary" to="/collection">Continue shopping</Link>
        </Empty>
      </main>
    );
  }

  function field(k, v) {
    setCustomer(c => ({ ...c, [k]: v }));
  }

  async function placeOrder(paymentStatus, e) {
    e.preventDefault();
    const form = e.currentTarget.closest('form');
    if (form && !form.reportValidity()) return;
    setBusy(true);
    setFormError('');
    try {
      // Revalidate stock right before submitting
      await send('/cart/quote', 'POST', { items: cart });
      const payload = {
        items: cart,
        payment: paymentStatus,
        requestId: requestId.current,
        customer: {
          ...customer,
          billing: same ? customer.shipping : customer.billing,
          gst: gstOn ? customer.gst : null
        }
      };
      const order = await send('/orders', 'POST', payload);
      sessionStorage.setItem('nova-result', JSON.stringify(order));
      await refresh();
      if (paymentStatus === 'success') {
        setCart([]);
        notify(`Order ${order.id} placed successfully!`);
      } else {
        notify(`Simulated payment failure recorded (${order.id}).`);
      }
      navigate(`/result/${order.id}`);
    } catch (err) {
      setFormError(err.message);
      checkQuote();
      refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page checkout-page">
      <div className="page-heading">
        <span className="eyebrow">Order / Checkout</span>
        <h1>Complete your order</h1>
        {!user && (
          <p>
            Checking out as guest.{' '}
            <button type="button" className="text-link" onClick={() => openLogin('Sign in to pre-fill details and track orders.')}>
              Sign in with Email OTP
            </button>
          </p>
        )}
      </div>

      {!cart.length ? (
        <Empty title="Your shopping bag is empty">
          <Link className="primary" to="/collection">Browse products <ArrowRight size={15} /></Link>
        </Empty>
      ) : (
        <div className="checkout-grid">
          <form className="checkout-card form-stack" onSubmit={e => e.preventDefault()}>
            <h2>Customer details</h2>
            <div className="form-grid">
              <label>Full name<input required value={customer.name} onChange={e => field('name', e.target.value)} /></label>
              <label>Mobile number<input required type="tel" value={customer.mobile} onChange={e => field('mobile', e.target.value)} /></label>
              <label style={{ gridColumn: '1 / -1' }}>Email address<input required type="email" value={customer.email} onChange={e => field('email', e.target.value)} /></label>
            </div>

            <h3>Shipping address</h3>
            <AddressFields value={customer.shipping} onChange={v => field('shipping', v)} />

            <label className="check">
              <input type="checkbox" checked={same} onChange={e => setSame(e.target.checked)} /> Billing address is the same as shipping address
            </label>
            {!same && (
              <>
                <h3>Billing address</h3>
                <AddressFields value={customer.billing} onChange={v => field('billing', v)} />
              </>
            )}

            <label className="check">
              <input type="checkbox" checked={gstOn} onChange={e => setGstOn(e.target.checked)} /> Add optional business GST details for invoice
            </label>
            {gstOn && (
              <div className="form-grid">
                <label>Business name<input required value={customer.gst.name} onChange={e => field('gst', { ...customer.gst, name: e.target.value })} /></label>
                <label>GSTIN (15 characters)<input required value={customer.gst.gstin} onChange={e => field('gst', { ...customer.gst, gstin: e.target.value.toUpperCase() })} placeholder="29ABCDE1234F1Z5" /></label>
                <label>Business address<input required value={customer.gst.address} onChange={e => field('gst', { ...customer.gst, address: e.target.value })} /></label>
                <label>Registered state<input required value={customer.gst.state} onChange={e => field('gst', { ...customer.gst, state: e.target.value })} /></label>
              </div>
            )}

            {stockError && <div className="error-banner"><strong>Stock issue:</strong> {stockError}</div>}
            {formError && <div className="error-banner">{formError}</div>}

            <h3>Complete Order — Payment Simulation</h3>
            <p className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
              No real payment gateway is charged. Choose a simulated payment outcome to test both workflows:
            </p>
            <div className="payment-choices">
              <button type="button" className="pay-btn success" disabled={busy || !quote || !!stockError} onClick={e => placeOrder('success', e)}>
                <strong><CheckCircle2 size={15} style={{ verticalAlign: 'middle', color: '#16a34a' }} /> Payment Success</strong>
                <span>Deduct stock, generate PDF invoice & confirm</span>
              </button>
              <button type="button" className="pay-btn failed" disabled={busy || !quote || !!stockError} onClick={e => placeOrder('failed', e)}>
                <strong><XCircle size={15} style={{ verticalAlign: 'middle', color: '#dc2626' }} /> Payment Failed</strong>
                <span>Send to Admin review without deducting stock</span>
              </button>
            </div>
          </form>

          <aside className="summary glass">
            <h2>Order summary</h2>
            {quote ? (
              <>
                {quote.lines.map(l => (
                  <div className="summary-line" key={l.productId + l.colour + l.size}>
                    <div>
                      <strong>{l.name}</strong>
                      <small>{l.colour} / {l.size} × {l.quantity}</small>
                      <small>MRP {money(l.mrp)} · Offer {money(l.price)} {l.gst ? `· GST ${l.gst}%` : ''}</small>
                    </div>
                    <strong className="mono">{money(l.price * l.quantity)}</strong>
                  </div>
                ))}
                <div className="summary-line"><span>Subtotal</span><strong className="mono">{money(quote.subtotal)}</strong></div>
                <div className="summary-line"><span>GST / Tax</span><strong className="mono">{money(quote.tax)}</strong></div>
                <div className="summary-line"><span>Shipping</span><strong className="mono">{quote.shipping ? money(quote.shipping) : 'FREE'}</strong></div>
                <div className="summary-line summary-total"><span>Final payable</span><strong className="mono">{money(quote.total)}</strong></div>
                <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>All totals and taxes are calculated and verified on the backend.</p>
              </>
            ) : (
              <p>{stockError ? 'Resolve stock issues in your bag to proceed.' : 'Calculating verified totals…'}</p>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}

export function OrderResult() {
  const { id } = useParams();
  const { user, openLogin } = useShop();
  let order = null;
  try {
    const parsed = JSON.parse(sessionStorage.getItem('nova-result'));
    if (parsed?.id === id) order = parsed;
  } catch {}

  const failed = order?.payment === 'failed';
  return (
    <main className="page">
      <div className="auth-card" style={{ margin: '0 auto', textAlign: 'center', alignItems: 'center', maxWidth: 540 }}>
        {failed ? <XCircle size={48} color="#dc2626" /> : <CheckCircle2 size={48} color="#16a34a" />}
        <h1>{failed ? 'Payment Failed' : 'Order Confirmed'}</h1>
        {order && (
          <>
            <p className="mono" style={{ fontSize: 14 }}>Order ID: <strong>{order.id}</strong></p>
            <p>
              {failed
                ? 'Your order has been logged for administrative review. No stock was deducted and no invoice was generated. An admin may later approve or cancel it.'
                : `Thank you! Your payment succeeded (${money(order.total)}). Your order is now On Process and invoice ${order.invoice} is ready.`}
            </p>
          </>
        )}
        <div className="choices" style={{ justifyContent: 'center', marginTop: 8 }}>
          {!failed && user && <Link className="primary" to={`/user/orders/${id}`}>View order & invoice</Link>}
          {!failed && !user && (
            <button className="primary" onClick={() => openLogin('Sign in with the email used at checkout to view your order & PDF invoice.')}>
              Sign in to view invoice
            </button>
          )}
          <Link className="secondary" to="/collection">Continue shopping</Link>
        </div>
      </div>
    </main>
  );
}
