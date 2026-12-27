import { db } from '../firebase';
import {
  collection, doc, getDocsFromServer, writeBatch, deleteField, serverTimestamp,
} from 'firebase/firestore';
import { planCostMove } from './productCosts';

const COLLECTIONS = {
  products: ['variants'],
  productCosts: [],
  categories: [],
  packs: ['packItems'],
  manuels: [],
  storySeries: [],
  schools: ['schoolLists'],
  orders: ['orderItems'],
  sales: ['saleItems'],
  drafts: [],
  clients: [],
  users: [],
  suppliers: [],
  purchaseOrders: ['items'],
  arrivals: [],
  payments: [],
  invoices: [],
  bags: [],
  services: [],
  stockMovements: [],
  priceChanges: [],
  settings: [],
  counters: [],
};

const PARALLEL = 20;

async function inChunks(list, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += PARALLEL) {
    out.push(...await Promise.all(list.slice(i, i + PARALLEL).map(fn)));
  }
  return out;
}

// Dates keep their exact value, so the file could be loaded back later.
export function toPlain(value) {
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.toMillis === 'function') return { __timestamp: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(toPlain);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]));
}

// Reads every collection from the server (never the local cache).
// Collections that can't be read are listed in `failed`, never skipped silently.
export async function buildBackup(onProgress = () => {}) {
  const data = {};
  const counts = {};
  const failed = [];

  for (const [name, subs] of Object.entries(COLLECTIONS)) {
    onProgress(name);
    try {
      const snap = await getDocsFromServer(collection(db, name));
      data[name] = await inChunks(snap.docs, async d => {
        const entry = { id: d.id, data: toPlain(d.data()) };
        for (const sub of subs) {
          const subSnap = await getDocsFromServer(collection(db, name, d.id, sub));
          entry[sub] = subSnap.docs.map(s => ({ id: s.id, data: toPlain(s.data()) }));
          counts[`${name}/${sub}`] = (counts[`${name}/${sub}`] || 0) + subSnap.size;
        }
        return entry;
      });
      counts[name] = snap.size;
    } catch (err) {
      console.error(`Backup: ${name}`, err);
      failed.push(name);
    }
  }
  return { version: 1, createdAt: new Date().toISOString(), counts, failed, data };
}

export function downloadJson(content, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function readCostPlans() {
  const [productsSnap, costsSnap] = await Promise.all([
    getDocsFromServer(collection(db, 'products')),
    getDocsFromServer(collection(db, 'productCosts')),
  ]);
  const existing = Object.fromEntries(costsSnap.docs.map(d => [d.id, d.data()]));
  const plans = await inChunks(productsSnap.docs, async d => {
    const variantsSnap = await getDocsFromServer(collection(db, 'products', d.id, 'variants'));
    const variants = variantsSnap.docs.map(v => ({ id: v.id, ...v.data() }));
    const plan = planCostMove(d.data(), variants, existing[d.id]);
    return plan && { id: d.id, ...plan };
  });
  return plans.filter(Boolean);
}

// Copies each buy price to productCosts and removes it from the public product
// in the same batch, so a price can never be removed without being copied.
// Safe to run again after an interruption.
export async function moveCosts(onProgress = () => {}) {
  const plans = await readCostPlans();
  let done = 0;
  for (const plan of plans) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'productCosts', plan.id), { ...plan.cost, updatedAt: serverTimestamp() });
    if (plan.cleanProduct) batch.update(doc(db, 'products', plan.id), { basePriceCost: deleteField() });
    plan.cleanVariantIds.forEach(vid => {
      batch.update(doc(db, 'products', plan.id, 'variants', vid), { priceCost: deleteField() });
    });
    await batch.commit();
    onProgress(++done, plans.length);
  }
  const remaining = (await readCostPlans()).length;
  return { moved: done, remaining };
}
