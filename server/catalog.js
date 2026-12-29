import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const editorialEntries = [
  ['Handwoven Everyday Kurti', 'Kurtis', 'Kurtis', 'collection-image_3.png', 2899, 1899, 'Organic cotton weave', 'Warm Cream', ['editorial-image_1.png', 'editorial-image_2.png']],
  ['NOVA Relaxed Oxford Shirt', 'Shirts', 'Shirts', 'collection-image_2.png', 2499, 1699, 'Breathable woven cotton', 'Deep Olive', ['editorial-image_3.png', 'editorial-image_4.png']],
  ['Indigo Straight Fit Jeans', 'Jeans', 'Jeans', 'collection-image_4.png', 3299, 2299, 'Stretch selvedge denim', 'Blue', ['editorial-image_5.png', 'editorial-image_6.png']],
  ['Everyday Graphic T-Shirt', 'T-Shirts', 'T-Shirts', 'collection-image_5.png', 1499, 899, 'Combed cotton jersey', 'Sand', ['editorial-image_7.png']],
  ['Pleated Baggy Pants', 'Baggy Pants', 'Baggy Pants', 'collection-image_6.png', 2999, 1999, 'Tailored viscose blend', 'Saffron', ['editorial-image_8.png']],
  ['NOVA Tailored Formal Blazer', 'Formals', 'Formals', 'editorial-image_3.png', 6999, 4999, 'Wool blend suiting', 'Deep Olive', ['editorial-image_4.png']],
  ['Coffee Brown Leather Jacket', 'Leather Jackets', 'Leather Jackets', 'editorial-image_5.png', 5999, 1999, 'Pebbled leather finish', 'Coffee Brown', ['editorial-image_6.png']],
  ['Soft Drape Celebration Saree', 'Sarees', 'Sarees', 'editorial-image_8.png', 4999, 3499, 'Lightweight woven silk blend', 'Maroon', ['editorial-image_9.png']],
  ['Embroidered Everyday Jutti', 'Jutti', 'Jutti', 'jutti.svg', 2199, 1499, 'Textile upper with cushioned sole', 'Maroon', []]
];

const materialsByType = {
  'T-Shirts': '100% combed cotton jersey',
  Shirts: 'Breathable woven cotton',
  Jeans: 'Stretch selvedge denim',
  'Baggy Pants': 'Soft cotton-terry blend',
  Formals: 'Structured suiting blend',
  Kurtis: 'Hand-finished cotton blend',
  Sarees: 'Lightweight woven silk blend',
  'Leather Jackets': 'Soft leather finish with smooth lining',
  Jutti: 'Embroidered textile upper with cushioned sole'
};

const basePricesByType = {
  'T-Shirts': [799, 2499],
  Shirts: [1699, 3999],
  Jeans: [2499, 4999],
  'Baggy Pants': [1499, 2999],
  Formals: [2999, 6999],
  Kurtis: [1499, 4499],
  Sarees: [2999, 8999],
  'Leather Jackets': [4999, 9999],
  Jutti: [999, 2999]
};

export function allowedProductType(type, name = '') {
  const value = String(type || '').trim().toLowerCase();
  const title = String(name || '').toLowerCase();
  if (['kurta', 'kurtas', 'kurti', 'kurtis', 'kurta sets', 'tunics'].includes(value)) return 'Kurtis';
  if (value === 'shirts' || value === 'shirt') return 'Shirts';
  if (value === 'jeans') return 'Jeans';
  if (['tshirts', 't-shirt', 't-shirts', 't shirt', 't shirts'].includes(value)) return 'T-Shirts';
  if (['track pants', 'lounge pants', 'baggy pants'].includes(value)) return 'Baggy Pants';
  if (value === 'trousers') return 'Formals';
  if (['blazer', 'blazers', 'waistcoat', 'formal wear', 'formals'].includes(value)) return 'Formals';
  if (value === 'leather jackets' || (['jacket', 'jackets'].includes(value) && /leather/.test(title))) return 'Leather Jackets';
  if (['saree', 'sarees'].includes(value)) return 'Sarees';
  if (['jutti', 'juttis', 'juti', 'jutis'].includes(value)) return 'Jutti';
  return '';
}

const complementColours = {
  Black: ['Charcoal', 'Navy Blue'],
  White: ['Off White', 'Sand'],
  Blue: ['Navy Blue', 'Grey'],
  'Navy Blue': ['Black', 'Olive'],
  Grey: ['Black', 'Khaki'],
  Brown: ['Coffee Brown', 'Beige'],
  Beige: ['Cream', 'Olive'],
  Green: ['Olive', 'Black'],
  Red: ['Maroon', 'Black'],
  Pink: ['Peach', 'White'],
  Silver: ['Black', 'Gold'],
  Bronze: ['Brown', 'Gold'],
  Copper: ['Brown', 'Black'],
  Khaki: ['Olive', 'Sand'],
  Maroon: ['Black', 'Cream'],
  Teal: ['Navy Blue', 'White'],
  Purple: ['Lavender', 'Black'],
  Lavender: ['White', 'Grey'],
  Peach: ['Cream', 'Pink'],
  Cream: ['Beige', 'Sand'],
  'Off White': ['Cream', 'Grey'],
  'Coffee Brown': ['Brown', 'Black'],
  'Grey Melange': ['Black', 'Navy Blue'],
  Multi: ['Black', 'White'],
  Skin: ['Beige', 'Black']
};

function colourOptionsFor(item, primaryColour) {
  const base = complementColours[primaryColour] || [];
  let palette;
  if (item.group === 'Footwear') palette = ['Black', 'White', 'Brown', 'Blue', 'Grey'];
  else if (['Handbags', 'Belts'].includes(item.type)) palette = ['Black', 'Brown', 'Red', 'Blue', 'Beige'];
  else if (['Watches', 'Bracelet', 'Pendant'].includes(item.type)) palette = ['Black', 'Silver', 'Gold', 'Rose Gold'];
  else palette = ['Black', 'Navy Blue', 'Red', 'Olive', 'White', 'Grey'];
  return [...new Set([primaryColour, ...base, ...palette])].slice(0, 4);
}

function seeded(n) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function pickSizes(group, type) {
  if (group === 'Footwear' || type === 'Jutti') return ['6', '7', '8', '9', '10'];
  if (['Jeans', 'Baggy Pants'].includes(type)) return ['28', '30', '32', '34', '36'];
  if (type === 'Sarees') return ['Free Size'];
  if (group === 'Accessories') {
    if (type === 'Belts') return ['S', 'M', 'L', 'XL'];
    return ['One Size'];
  }
  return ['XS', 'S', 'M', 'L', 'XL'];
}

function buildDescription(item) {
  const material = materialsByType[item.type] || 'Quality woven textile';
  const colour = (item.colour || 'Neutral').toLowerCase();
  return `${item.name} crafted in ${material.toLowerCase()}. Finished in a timeless ${colour} tone for everyday versatility, effortless styling, and lasting comfort.`;
}

function gstForProduct(group, price) {
  if (group === 'Accessories') return 18;
  return price > 2500 ? 12 : 5;
}

export function editorialProducts() {
  const now = Date.now();
  return editorialEntries.map(([name, category, subCategory, image, mrp, price, material, colour, gallery], i) => ({
    id: 'nova-' + (i + 1),
    name,
    category,
    subCategory,
    image: '/images/' + image,
    images: ['/images/' + image, ...gallery.map(g => '/images/' + g)],
    mrp,
    price,
    material,
    description: `${name} from the NOVA exhibition archive. An architectural silhouette with considered details and a refined finish.`,
    active: true,
    gstEnabled: true,
    gst: 5,
    featured: i < 4,
    createdAt: new Date(now - i * 3600 * 1000).toISOString(),
    variants: [colour, ...(['Jutti'].includes(category) ? ['Black', 'Gold'] : ['Sand', 'Olive']).filter(c => c !== colour)]
      .flatMap(c => (category === 'Jutti' ? ['6', '7', '8', '9'] : ['XS', 'S', 'M', 'L', 'XL']).map(size => ({ colour: c, size, stock: 5 })))
  }));
}

export function importedCatalogProducts() {
  const catalogPath = path.join(__dirname, 'fashion-catalog.json');
  if (!fs.existsSync(catalogPath)) return [];
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const now = Date.now();

  return raw.map(source => ({ ...source, type: allowedProductType(source.type, source.name) }))
    .filter(item => item.type)
    .map((item, idx) => {
    const r1 = seeded(item.id + 1);
    const r2 = seeded(item.id + 17);
    const r3 = seeded(item.id + 31);
    const [minP, maxP] = basePricesByType[item.type] || [1199, 3499];
    const rawMrp = Math.round((minP + r1 * (maxP - minP)) / 50) * 50 - 1;
    const mrp = Math.max(299, rawMrp);
    // ~80% on offer (10% to 45% off), ~20% full MRP
    const hasDiscount = r2 > 0.2;
    const discountPct = hasDiscount ? Math.round(10 + r3 * 60) : 0;
    const price = hasDiscount ? Math.max(199, Math.round((mrp * (1 - discountPct / 100)) / 10) * 10 - 1) : mrp;
    const finalPrice = Math.min(price, mrp);

    const primaryColour = item.colour || 'Black';
    const colours = colourOptionsFor({ ...item, group: item.type === 'Jutti' ? 'Footwear' : 'Clothing' }, primaryColour);

    const sizes = pickSizes(item.group, item.type);
    const variants = [];
    colours.forEach((colour, ci) => {
      sizes.forEach((size, si) => {
        const rs = seeded(item.id + ci * 13 + si * 29);
        // Realistic distribution: mostly 4-16 in stock, occasional 1-3 low stock, rare 0 out of stock
        const stock = rs < 0.08 ? 0 : rs < 0.22 ? Math.ceil(rs * 12) : 4 + Math.floor(rs * 14);
        variants.push({ colour, size, stock });
      });
    });
    // Guarantee at least one variant has stock >= 3 on every seeded product
    if (variants.every(v => v.stock < 3)) variants[0].stock = 8;

    const image = `/images/catalog/fashion-${item.id}.jpg`;
    const gst = gstForProduct(item.type === 'Jutti' ? 'Footwear' : 'Clothing', finalPrice);

    return {
      id: `cat-${item.id}`,
      name: item.name,
      category: item.type,
      subCategory: item.type,
      image,
      images: [image],
      mrp,
      price: finalPrice,
      material: materialsByType[item.type] || 'Premium woven blend',
      description: buildDescription(item),
      active: true,
      gstEnabled: gst > 0,
      gst,
      featured: idx < 8 || (item.type === 'Jutti' && idx < 35) || (item.type === 'Kurtis' && r1 > 0.72),
      createdAt: new Date(now - (idx + 8) * 1800 * 1000).toISOString(),
      variants
    };
  });
}

export function attachColourwayImages(products) {
  const catalogPath = path.join(__dirname, 'fashion-catalog.json');
  if (!fs.existsSync(catalogPath)) return products;
  const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const sourceById = new Map(raw.map(item => [String(item.id), item]));
  const candidatesByTypeColour = new Map();
  for (const item of raw) {
    const type = allowedProductType(item.type, item.name);
    const key = `${type}|${String(item.colour || '').toLowerCase()}`;
    if (!candidatesByTypeColour.has(key)) candidatesByTypeColour.set(key, []);
    candidatesByTypeColour.get(key).push(item);
  }
  const tokens = name => String(name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(word => word.length > 2 && !['mens','womens','women','woman','men','shirt','shirts','tshirt','tshirts','tee','tees','solid','printed'].includes(word));
  return products.map(product => {
    const id = String(product.id || '').replace(/^cat-/, '');
    const source = sourceById.get(id);
    if (!Array.isArray(product.variants)) return product;
    const type = source ? allowedProductType(source.type, source.name) : allowedProductType(product.category, product.name);
    if (!type) return product;
    const ownColour = source?.colour || product.variants[0]?.colour;
    const ownImage = source ? `/images/catalog/fashion-${source.id}.jpg` : product.image;
    const ownTokens = new Set(tokens(source?.name || product.name));
    const variants = product.variants.map(variant => {
      const colour = String(variant.colour || '');
      const matching = candidatesByTypeColour.get(`${type}|${colour.toLowerCase()}`) || [];
      const candidate = matching.filter(item => String(item.id) !== id).sort((a, b) => {
        const score = item => tokens(item.name).reduce((sum, word) => sum + (ownTokens.has(word) ? 1 : 0), 0);
        return score(b) - score(a);
      })[0];
      const image = colour.toLowerCase() === String(ownColour || '').toLowerCase() ? ownImage : candidate ? `/images/catalog/fashion-${candidate.id}.jpg` : ownImage;
      const imageSourceId = image === ownImage ? (source?.id || id) : candidate?.id || source?.id || id;
      return { ...variant, image, imageSourceId };
    });
    return { ...product, variants };
  });
}
export function initialProducts() {
  return attachColourwayImages([...editorialProducts(), ...importedCatalogProducts()]);
}

export function defaultAdminAccount() {
  const configuredEmail = process.env.ADMIN_LOGIN_EMAIL;
  const configuredPassword = process.env.ADMIN_LOGIN_PASSWORD;
  if (process.env.NODE_ENV === 'production' && (!configuredEmail || !configuredPassword)) {
    throw new Error('Set ADMIN_LOGIN_EMAIL and ADMIN_LOGIN_PASSWORD before starting in production.');
  }
  const email = (configuredEmail || 'admin@nova.example').toLowerCase();
  const password = configuredPassword || 'NovaAdmin@2026';
  return {
    id: 'admin-root',
    name: 'NOVA Studio Admin',
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
    active: true,
    createdAt: new Date().toISOString()
  };
}

export const defaultSettings = {
  maxOtpAttempts: 3,
  lockoutMinutes: 10,
  otpMinutes: 5,
  deliveryDuration: 2,
  deliveryUnit: 'days',
  shipping: 0
};
