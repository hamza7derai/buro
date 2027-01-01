// Two ways a product can hold several things. Pure.
//
// 1. `madeOf`: a pack the shop puts together (Reliure = spirale + 2 covers, Taoki
//    = 5 books). Each article inside is a normal product with its own code and
//    stock. The pack has no stock of its own: selling one takes what is inside.
//      [{ ids: [productId, ...], quantity }]   several ids = one of these, the
//    first is the usual one.
// 2. `pieces`: books never sold apart (Student's + Activity book), each with its
//    own barcode. One product, one stock: every book is scanned, one is sold.
//      [{ name, code }]

export const isMade = p => !!p?.madeOf?.length;
export const hasPieces = p => p?.pieces?.length > 1;
const stockOf = p => p?.totalStock ?? 0;
const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;

// What is inside, with the products. A deleted one is left out.
export const insideOf = (product, byId) => (product?.madeOf || [])
  .map(m => ({ quantity: m.quantity || 1, choices: (m.ids || []).map(id => byId.get(id)).filter(p => p && !isMade(p)) }))
  .filter(m => m.choices.length);

// How many packs can be made with what is on the shelf.
export function madeStock(product, byId) {
  const inside = insideOf(product, byId);
  if (!inside.length) return 0;
  return Math.max(0, Math.min(...inside.map(m => Math.floor(m.choices.reduce((s, p) => s + Math.max(0, stockOf(p)), 0) / m.quantity))));
}

// The normal prices of what is inside, added up. 0 while one of them has none.
export function insideSum(product, byId) {
  const each = (product?.madeOf || []).map(m => (byId.get(m.ids?.[0])?.basePriceSell || 0) * (m.quantity || 1));
  return each.length && each.every(n => n > 0) ? cents(each.reduce((s, n) => s + n, 0)) : 0;
}
// A promotion typed when the articles cost `before` keeps its percentage.
export const movePromo = (promoPrice, before, after) => (before > 0 && after !== before ? cents(Math.round(promoPrice * after / before * 2) / 2) : promoPrice);

// `priceFollows`: the pack costs what its articles cost. `basePriceSell` in the
// database is only their sum on the day it was saved: here it becomes the one of
// today, and `insidePrices` lets getPrice() see their promotions.
function followPrice(p, byId) {
  const sum = p.priceFollows ? insideSum(p, byId) : 0;
  if (!sum) return {};
  return {
    basePriceSell: sum,
    ...(p.promo?.enabled && { promo: { ...p.promo, promoPrice: movePromo(p.promo.promoPrice, p.basePriceSell, sum) } }),
    insidePrices: p.madeOf.map(m => { const x = byId.get(m.ids[0]); return { basePriceSell: x.basePriceSell, promo: x.promo || null, quantity: m.quantity || 1 }; }),
  };
}

// The list of products, each pack with the stock of what it holds. It counts as
// counted once each of its articles is.
export function withMadeStock(products) {
  if (!products.some(isMade)) return products;
  const byId = new Map(products.map(p => [p.id, p]));
  return products.map(p => {
    if (!isMade(p)) return p;
    const inside = insideOf(p, byId);
    const counted = inside.length > 0 && inside.every(m => m.choices.some(c => c.countedAt));
    return { ...p, ...followPrice(p, byId), totalStock: madeStock(p, byId), countedAt: counted ? inside[0].choices.find(c => c.countedAt).countedAt : null };
  });
}

// Which articles leave for one pack. Between several, the usual one, or the first
// that is still there.
export const pickInside = (product, byId, units = 1) => insideOf(product, byId).map(m => ({
  productId: (m.choices.find(p => stockOf(p) >= m.quantity * units) || m.choices[0]).id, quantity: m.quantity,
}));

// The books of a pack that can be scanned one by one instead of the pack.
export const booksOf = p => (p?.isManuel && isMade(p) && p.madeOf.every(m => m.ids?.length === 1 && (m.quantity || 1) === 1) ? p.madeOf.map(m => m.ids[0]) : []);

// A line of stock on a pack becomes one line per article. `pack` stays on the
// movement; its `delta` only on the first one, to count the pack once.
export function openPacks(lines, products) {
  if (!lines.length || !products.some(isMade)) return lines;
  const byId = new Map(products.map(p => [p.id, p]));
  return lines.flatMap(l => {
    const p = byId.get(l.productId);
    if (!isMade(p)) return [l];
    return pickInside(p, byId, l.delta < 0 ? -l.delta : 1).map((c, i) => ({
      productId: c.productId, variantId: null, delta: l.delta * c.quantity, pack: { id: p.id, name: p.name || '', delta: i ? 0 : l.delta },
    }));
  });
}

// What a sale keeps of a pack: a refund puts back these articles.
export function soldInside(products, productId) {
  const p = products.find(x => x.id === productId);
  return isMade(p) ? { made: true, components: pickInside(p, new Map(products.map(x => [x.id, x]))) } : {};
}

// Buy price of a pack: 0 while one of its articles has none.
export function madeCost(product, byId, costOf) {
  const each = insideOf(product, byId).map(m => costOf(m.choices[0]) * m.quantity);
  return each.length && each.every(c => c > 0) ? cents(each.reduce((s, c) => s + c, 0)) : 0;
}

// The books scanned one by one at the caisse make a whole pack, sold for less.
// `lines`: { productId, units, kind, qty, priceSell, priceTyped }.
export function packInCart(cart, products, priceOf) {
  const free = id => cart.find(i => i.productId === id && (i.units || 1) === 1 && (i.kind || 'sale') === 'sale' && !i.priceTyped && !i.components);
  for (const p of products) {
    const ids = booksOf(p);
    if (ids.length < 2 || p.isVisible === false || !ids.every(free)) continue;
    const qty = Math.min(...ids.map(id => free(id).qty));
    const apart = cents(ids.reduce((s, id) => s + free(id).priceSell, 0));
    const price = priceOf(p);
    if (price > 0 && price < apart - 0.004) return { product: p, ids, qty, saved: cents((apart - price) * qty) };
  }
  return null;
}

// ─── Pieces: how many of each book were scanned. Nothing kept = all of them. ───
export const pieceName = (product, i) => product?.pieces?.[i]?.name || `Livre ${i + 1}`;
// Caisse: scanning book `i` once more.
export function scanPiece({ qty, got }, i, n) {
  const next = got?.length === n ? [...got] : Array(n).fill(qty);
  next[i] += 1;
  const most = Math.max(...next);
  return { qty: most, got: next.every(x => x === most) ? null : next };
}
// The books not scanned yet, by name.
export function piecesLeft(product, { qty, got }) {
  return hasPieces(product) && got?.length === product.pieces.length ? got.flatMap((x, i) => (x < qty ? [pieceName(product, i)] : [])) : [];
}

// Bag or order: `pieceGot` holds the books of the set being gathered. The stock
// moves when the set is complete.
export function putPiece(l, i, n) {
  const got = l.pieceGot?.length === n ? [...l.pieceGot] : Array(n).fill(0);
  if ((l.whole || 0) + got[i] >= l.quantity) return null;
  got[i] += 1;
  const full = got.every(Boolean);
  return { line: { ...l, whole: (l.whole || 0) + (full ? 1 : 0), pieceGot: full ? got.map(x => x - 1) : got }, full };
}
export const waitingPieces = (product, l) => (hasPieces(product) && l.pieceGot?.some(Boolean) ? l.pieceGot.flatMap((x, i) => (x ? [] : [pieceName(product, i)])) : []);
