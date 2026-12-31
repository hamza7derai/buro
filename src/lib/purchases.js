import { flat } from './codes';
import { guessProduct } from './productSmart';
import { matchProduct } from './schoolLists';
import { supplierPrice } from './productCosts';
import { cleanSeries, keyOf, publisherKey, sameHouse, seriesOfProduct, withSubject } from './series';

// Everything about buying that needs no Firebase.
export const cents = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// ─── Lines of a paper (bon de livraison or facture) ───
// `listPrice` and `discount` are what the paper says; `qty` too. `got` is what
// was really counted. The paper's amount is what the supplier asks for.
export const unitCost = l => (l.listPrice || 0) * (1 - (l.discount || 0) / 100);
export const lineTotal = l => cents((l.qty || 0) * unitCost(l));
export const gotOf = (l, counts = {}) => counts[l.key]?.got ?? l.qty ?? 0;
export function totalsOf(lines, counts = {}) {
  const total = cents(lines.reduce((s, l) => s + lineTotal(l), 0));
  const missing = lines.map(l => ({ line: l, n: Math.max(0, (l.qty || 0) - gotOf(l, counts)) })).filter(x => x.n > 0);
  return {
    total, missing,
    units: lines.reduce((s, l) => s + (l.qty || 0), 0),
    missingUnits: missing.reduce((s, x) => s + x.n, 0),
    missingAmount: cents(missing.reduce((s, x) => s + x.n * unitCost(x.line), 0)),
  };
}

// ─── Who sells what, and at what price ───
// /productCosts/{productId}.offers = { [supplierId]: { listPrice, discount, cost, code, at } }
// is filled in by each arrival: the last price of every supplier.
export const offersOf = (own, suppliers) => Object.entries(own?.offers || {})
  .map(([id, o]) => ({ ...o, supplierId: id, supplier: suppliers.find(s => s.id === id) || null }))
  .filter(o => o.supplier && o.cost > 0)
  .sort((a, b) => a.cost - b.cost);

// `supplier.owns`: the publishers, brands or series taken from him ("Esprit", "Excel").
// A series said by its name goes before its publisher.
const has = (text, word) => ` ${text} `.includes(` ${word} `);
const clean = s => flat(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The brand of a pen or a tape ("EXPRESS") is never a publisher ("Express Publishing").
const HOUSE = /\b(editions?|editeur|editor|publishing|publishers?|maison)\b/;
export function ownerOf(product, suppliers) {
  if (!product) return null;
  const book = product.isManuel || product.isBook || !!product.bookInfo?.publisher;
  const fits = name => book || !HOUSE.test(clean(name));
  const makers = [product.manuelInfo?.edition, product.brand, product.bookInfo?.publisher].filter(Boolean);
  const maker = clean(makers.join(' '));
  const houses = makers.map(publisherKey);
  const title = product.isManuel ? seriesOfProduct(product) : '';
  const series = title ? [title, withSubject(title, product.manuelInfo?.subject)].map(keyOf) : [];
  const name = clean(product.name);
  let best = null;
  suppliers.forEach(s => (s.owns || []).forEach(o => {
    const w = clean(o);
    // The publisher says it for sure; a series is the first word(s) of the name.
    const score = !w ? 0 : series.includes(keyOf(o)) || series.includes(keyOf(cleanSeries(o))) ? 200 + w.length : has(maker, w) || (fits(o) && houses.includes(publisherKey(o))) ? 100 + w.length : name === w || name.startsWith(`${w} `) ? w.length : 0;
    if (score && (!best || score > best.score)) best = { supplier: s, score };
  }));
  // A house that sells its own books: the supplier has its name.
  return best?.supplier || suppliers.find(s => fits(s.name) && makers.some(m => sameHouse(m, s.name))) || null;
}

// The supplier to order from: the cheapest known one, unless the product's own
// house has not been tried yet.
export function bestSupplier(product, own, suppliers) {
  const offers = offersOf(own, suppliers);
  const owner = ownerOf(product, suppliers);
  if (owner && !offers.some(o => o.supplierId === owner.id)) return { supplier: owner, cost: 0, owner: true, offers };
  if (!offers.length) return null;
  const least = offers[0].cost;
  const first = offers.find(o => o.supplierId === owner?.id && o.cost - least < 0.005) || offers[0];
  return { supplier: first.supplier, cost: first.cost, owner: first.supplierId === owner?.id, offers };
}

// "Better elsewhere": shown on a line bought from someone else.
export function betterThan(product, own, suppliers, supplierId, cost) {
  const offers = offersOf(own, suppliers);
  const here = cost || offers.find(o => o.supplierId === supplierId)?.cost || 0;
  const owner = ownerOf(product, suppliers);
  if (owner && owner.id !== supplierId && !offers.some(o => o.supplierId === owner.id)) return { supplier: owner, cost: 0 };
  const best = offers[0];
  return best && best.supplierId !== supplierId && (!here || here - best.cost > 0.009) ? { supplier: best.supplier, cost: best.cost } : null;
}

// Publishers met in his arrivals and not yet known as his.
export function guessOwns(supplier, products) {
  const n = new Map();
  products.forEach(p => { const e = p.manuelInfo?.edition || p.bookInfo?.publisher; if (e) n.set(e, (n.get(e) || 0) + 1); });
  const known = (supplier.owns || []).map(clean);
  return [...n].filter(([e]) => !known.includes(clean(e))).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([e]) => e);
}

// Who a publisher or a series is taken from, and the change of `owns` that says so.
const sameName = (a, b) => publisherKey(a) === publisherKey(b) || publisherKey(cleanSeries(a)) === publisherKey(cleanSeries(b));
export const sellerOf = (name, suppliers) => (name ? suppliers.find(s => (s.owns || []).some(o => sameName(o, name))) || suppliers.find(s => sameHouse(s.name, name)) : null) || null;
// `was`: its old name, when it changes.
export const sellerPlan = (name, supplierId, suppliers, was = name) => suppliers.map(s => {
  const rest = (s.owns || []).filter(o => !sameName(o, name) && !sameName(o, was));
  const owns = s.id === supplierId ? [...rest, name] : rest;
  return { id: s.id, owns, changed: owns.join('\n') !== (s.owns || []).join('\n') };
}).filter(x => x.changed);

export const byHisCode = (code, costs, supplierId) => {
  const c = flat(code).trim();
  return c ? Object.keys(costs).find(id => flat(costs[id]?.offers?.[supplierId]?.code).trim() === c) || null : null;
};

// ─── Sell price of an arrival ───
// The price on a book's paper is the price printed on it: the one it is sold at.
export const soldAtHisPrice = p => !!(p?.isManuel || p?.isBook);

// What the line will be sold at. `sell` is only there when someone typed it.
export function sellOf(line, product) {
  if (line.sell != null) return line.sell;
  if (line.listPrice > 0 && (line.isNew ? line.place?.manuel : soldAtHisPrice(product))) return line.listPrice;
  return product?.basePriceSell || 0;
}
export const mixedColors = variants => new Set(variants.map(v => v.priceSell || 0)).size > 1;

// ─── A line of an arrival ───
const newKey = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const isBarcode = c => /^\d{8,14}$/.test(String(c).trim());

// `paper`: what is written on the bon. The rest comes from the last time this
// supplier brought it.
export function makeLine({ product = null, variant = null, paper = {}, costs = {}, supplier = null, check = false }) {
  const own = costs[product?.id];
  const last = own?.offers?.[supplier?.id];
  const known = supplierPrice(own);
  return {
    key: newKey(), productId: product?.id || null, variantId: variant?.id || null,
    code: paper.code || last?.code || '', name: paper.name || [product?.name, variant?.label].filter(Boolean).join(' '),
    qty: paper.qty ?? null,
    listPrice: paper.listPrice ?? (last?.listPrice || known.listPrice || (soldAtHisPrice(product) ? product.basePriceSell || 0 : 0)),
    discount: paper.discount ?? last?.discount ?? supplier?.discount ?? known.discount ?? 0,
    sell: paper.sell ?? null, isNew: false, barcode: '', check, orderIndex: paper.orderIndex ?? null,
  };
}
// Gives a line of the paper its product. `check`: a person has to say yes.
export function linkLine(paper, { products, costs, supplier, findCode }) {
  const hisId = supplier && byHisCode(paper.code, costs, supplier.id);
  const his = hisId && products.find(p => p.id === hisId);
  if (his) return makeLine({ product: his, paper, costs, supplier });
  // A short code of his can be another article's code in the shop.
  const hit = paper.code && (paper.ours || isBarcode(paper.code)) && findCode(paper.code);
  if (hit && !hit.lot) return makeLine({ product: hit.product, variant: hit.variant, paper, costs, supplier });
  const like = matchProduct(paper.name, products);
  return makeLine({ product: like?.product, paper, costs, supplier, check: !!like && !like.sure });
}
export function asNew(line, products, productId) {
  const { from, ...place } = guessProduct(line.name, products) || {}; // eslint-disable-line no-unused-vars
  return { ...line, isNew: true, check: false, productId, variantId: null, barcode: isBarcode(line.code) ? line.code : line.barcode || '', place };
}
// A prepared file can say where a new article goes (`shelf`: names of the category,
// subcategory, type): the line is then a new article without asking.
export function asPrepared(line, paper, categories, products, productId) {
  if (isLinked(line) || !paper.shelf) return line;
  const path = [];
  for (const name of paper.shelf) {
    const c = categories.find(x => flat(x.name) === flat(name) && (x.parentId || null) === (path.at(-1) || null));
    if (!c) break;
    path.push(c.id);
  }
  const fresh = asNew(line, products, productId);
  return { ...fresh, place: { manuel: false, categoryId: path[0] || '', subcategoryId: path[1] || '', typeId: path[2] || '', tags: paper.tags || [] } };
}
export const isLinked = l => !!l.productId && !l.check;

export const schoolYearStart = (now = new Date()) => new Date(now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1, 2, 1);
