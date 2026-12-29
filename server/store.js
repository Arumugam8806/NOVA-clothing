import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { initialProducts, editorialProducts, importedCatalogProducts, attachColourwayImages, allowedProductType, defaultSettings, defaultAdminAccount } from './catalog.js';

const collections = ['products', 'users', 'admins', 'sessions', 'otps', 'orders', 'wishlists', 'carts', 'outbox'];
let models, state, queue = Promise.resolve();
const file = path.resolve(process.env.DATA_FILE || 'data/demo-store.json');
const catalogSeedVersion = 7;

const fallbackColoursByGroup = {
  Accessories: ['Black', 'Brown', 'Red', 'Blue'],
  Footwear: ['Black', 'White', 'Brown', 'Blue'],
  default: ['Black', 'Blue', 'Red', 'Olive']
};

function ensureColourOptions(product) {
  if (!Array.isArray(product.variants) || !product.variants.length) return false;
  const existingColours = [...new Set(product.variants.map(v => v.colour).filter(Boolean))];
  if (product.subCategory === 'Handbags') {
    const retained = existingColours.filter(c => !['Black', 'Red', 'Blue'].includes(c)).slice(0, 2);
    const chosen = [...new Set([...retained, 'Red', 'Blue'])].slice(0, 4);
    if (chosen.length === existingColours.length && chosen.every(c => existingColours.includes(c))) return false;
    const sourceColour = existingColours[0];
    const stockBySize = new Map(product.variants.filter(v => v.colour === sourceColour).map(v => [v.size, v.stock]));
    product.variants = product.variants.filter(v => chosen.includes(v.colour));
    for (const colour of chosen) {
      if (existingColours.includes(colour)) continue;
      for (const [size, stock] of stockBySize) product.variants.push({ colour, size, stock });
    }
    return true;
  }
  if (existingColours.length >= 4) return false;
  const fallback = fallbackColoursByGroup[product.category] || fallbackColoursByGroup.default;
  const additions = fallback.filter(colour => !existingColours.some(current => current.toLowerCase() === colour.toLowerCase()));
  const chosen = [...existingColours, ...additions].slice(0, 4);
  if (chosen.length === existingColours.length) return false;
  const additionsToAdd = chosen.slice(existingColours.length);
  const source = new Map();
  for (const v of product.variants) {
    if (v.colour === existingColours[0]) source.set(v.size, v.stock);
  }
  for (const colour of additionsToAdd) {
    for (const [size, stock] of source) product.variants.push({ colour, size, stock });
  }
  return additionsToAdd.length > 0;
}

function ensureShape(raw) {
  const next = raw && typeof raw === 'object' ? raw : {};
  // Migrate legacy "customers" collection to "users"
  if (!Array.isArray(next.users) && Array.isArray(next.customers)) {
    next.users = next.customers;
  }
  for (const name of collections) {
    if (!Array.isArray(next[name])) next[name] = [];
  }
  delete next.customers;
  next.settings = { ...defaultSettings, ...(next.settings || {}) };

  let migrated = false;
  // Seed default admin account if none exist
  if (!next.admins.length) {
    next.admins.push(defaultAdminAccount());
    migrated = true;
  }

  // Upgrade legacy product records without changing customer edits.
  for (const p of next.products) {
    if (typeof p.gstEnabled !== 'boolean') {
      p.gstEnabled = Number(p.gst || 0) > 0;
      migrated = true;
    }
    if (!Array.isArray(p.images) || !p.images.length) {
      p.images = [p.image || '/images/hero.png'];
      migrated = true;
    }
    if ((next.settings.catalogSeedVersion || 0) < catalogSeedVersion && ensureColourOptions(p)) migrated = true;
  }

  if ((next.settings.catalogSeedVersion || 0) < catalogSeedVersion && process.env.SKIP_CATALOG_UPGRADE !== 'true') {
    const kept = next.products.map(product => {
      const type = allowedProductType(product.subCategory || product.category, product.name);
      return type ? { ...product, category: type, subCategory: type } : null;
    }).filter(Boolean);
    const ids = new Set(kept.map(product => product.id));
    const additions = [...editorialProducts(), ...importedCatalogProducts()].filter(product => !ids.has(product.id));
    next.products = [...kept, ...additions].slice(0, 2000);
    const productIds = new Set(next.products.map(product => product.id));
    for (const row of next.wishlists) row.items = (row.items || []).filter(id => productIds.has(id));
    for (const row of next.carts) row.items = (row.items || []).filter(item => productIds.has(item.productId));
    next.products = attachColourwayImages(next.products);
    next.settings.catalogSeedVersion = catalogSeedVersion;
    migrated = true;
  } else if (next.products.length === 0) {
    next.products = initialProducts().slice(0, 2000);
    next.products = attachColourwayImages(next.products);
    next.settings.catalogSeedVersion = catalogSeedVersion;
    migrated = true;
  } else if (next.products.length > 2000) {
    next.products = next.products.slice(0, 2000);
    migrated = true;
  }

  return { next, migrated };
}

export async function initialize() {
  if (process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI);
    models = Object.fromEntries(
      [...collections, 'settings'].map(name => [
        name,
        mongoose.models['Nova_' + name] ||
          mongoose.model(
            'Nova_' + name,
            new mongoose.Schema({ _id: String, data: mongoose.Schema.Types.Mixed }, { versionKey: false }),
            name
          )
      ])
    );
    const loaded = {};
    for (const name of collections) {
      loaded[name] = (await models[name].find().lean()).map(d => d.data);
    }
    const settingsDoc = await models.settings.findById('main').lean();
    loaded.settings = settingsDoc?.data || { ...defaultSettings };
    const databaseEmpty = await Promise.all(collections.map(name => models[name].countDocuments())).then(counts => counts.every(n => n === 0));
    if (databaseEmpty) {
      try {
        const backup = JSON.parse(await fs.readFile(file, 'utf8'));
        const { next } = ensureShape(backup);
        state = next;
        await persist(state);
        console.log(`Migrated ${state.products.length} products and existing account data from the local preview into MongoDB.`);
        return;
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
    const { next, migrated } = ensureShape(loaded);
    state = next;
    if (!settingsDoc || migrated) await persist(state);
  } else {
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
      const { next, migrated } = ensureShape(parsed);
      state = next;
      if (migrated) await persist(state);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      const { next } = ensureShape({});
      state = next;
      await persist(state);
    }
  }
}

async function persist(next) {
  if (models) {
    for (const name of collections) {
      const ids = next[name].map(d => String(d.id));
      if (ids.length) {
        await models[name].bulkWrite(
          next[name].map(d => ({
            replaceOne: { filter: { _id: String(d.id) }, replacement: { _id: String(d.id), data: d }, upsert: true }
          }))
        );
      }
      await models[name].deleteMany({ _id: { $nin: ids } });
    }
    await models.settings.replaceOne({ _id: 'main' }, { _id: 'main', data: next.settings }, { upsert: true });
  } else {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(next, null, 2));
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        await fs.rename(tmp, file);
        return;
      } catch (e) {
        if ((e.code === 'EPERM' || e.code === 'EBUSY' || e.code === 'EACCES') && attempt < 5) {
          await new Promise(r => setTimeout(r, 30 * (attempt + 1)));
          continue;
        }
        try {
          await fs.writeFile(file, JSON.stringify(next, null, 2));
          await fs.unlink(tmp).catch(() => {});
          return;
        } catch (fallbackErr) {
          await fs.unlink(tmp).catch(() => {});
          throw fallbackErr;
        }
      }
    }
  }
}

export function read() {
  return structuredClone(state);
}

export function change(fn) {
  const run = queue.then(async () => {
    const next = structuredClone(state);
    const result = await fn(next);
    await persist(next);
    state = next;
    return structuredClone(result);
  });
  queue = run.catch(() => {});
  return run;
}

export async function close() {
  await queue;
  if (models) await mongoose.disconnect();
}
