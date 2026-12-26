import { getPrice } from './pricing';
import { flat } from './codes';
import { variantStock } from './stock';

// A bag ("préparation") = the list of one child, prepared by the shop.
// A line: { productId, name, listText, quantity, unitPrice, book, parts, whole,
//           partsGot, givenWhole, givenSets }
// `parts`: ids of the books inside a set. A set is either one sealed pack
// (`whole`) or its books scanned one by one (`partsGot`).

export const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
// 12 → 0012, the paper ticket. An online order has its own letter: W12.
export const bagCode = n => (typeof n === 'string' ? n : n ? String(n).padStart(4, '0') : '—');
// `/counters/{numberKey}` = { bagId }: who has this ticket number this year.
export const numberKey = (season, n) => `bag-${season.slice(0, 4)}-${bagCode(n)}`;
export const isStarted = bag => bag.closed || !!bag.paid || bag.lines.some(l => l.whole || Object.values(l.partsGot || {}).some(Boolean));

export const setsGot = l => (l.parts?.length ? Math.min(...l.parts.map(id => l.partsGot?.[id] || 0)) : 0);
export const gotOf = l => (l.whole || 0) + setsGot(l);
export const givenOf = l => (l.givenWhole || 0) + (l.givenSets || 0);
export const missingOf = l => Math.max(0, l.quantity - gotOf(l));
export const missingParts = l => (l.parts || []).filter(id => (l.partsGot?.[id] || 0) < l.quantity - (l.whole || 0));

export function newLine(product, { quantity = 1, listText = '', name = '', unitPrice, category = '', book = false } = {}) {
  const shelf = [product?.famille, ...(product?.categoryPath || []), category].join(' ');
  return {
    productId: product?.id || null,
    name: product?.name || name || listText,
    listText,
    quantity: Number(quantity) || 1,
    unitPrice: unitPrice ?? getPrice(product).price,
    book: product ? !!product.isManuel || flat(shelf).includes('livre') : book,
    parts: product?.setParts || [],
    whole: 0, partsGot: {}, givenWhole: 0, givenSets: 0,
  };
}

export function bagState(bag) {
  if (bag.status === 'cancelled') return 'cancelled';
  const lines = bag.lines || [];
  if (!lines.length) return 'open';
  if (lines.every(l => givenOf(l) >= l.quantity)) return 'done';
  if (lines.some(l => givenOf(l) > 0)) return 'taken';
  return lines.every(l => missingOf(l) === 0) ? 'ready' : 'open';
}

// What was already taken keeps the price it was sold at (`spent`).
export const totalOf = bag => cents((bag.spent || 0) + (bag.lines || []).reduce((s, l) => s + Math.max(0, l.quantity - givenOf(l)) * l.unitPrice, 0));
export const unpricedOf = bag => (bag.lines || []).filter(l => !l.unitPrice && givenOf(l) < l.quantity);

// The bag at the prices of today, except what the parent already took and the
// prices typed by hand for this bag (`priceFixed`).
export function todayPrices(bag, products) {
  if (!bag?.lines || bag.status === 'cancelled') return bag;
  const byId = new Map(products.map(p => [p.id, getPrice(p)]));
  return {
    ...bag,
    lines: bag.lines.map(l => {
      const now = byId.get(l.productId);
      return now?.price && !l.priceFixed && givenOf(l) < l.quantity ? { ...l, unitPrice: now.price, oldPrice: now.oldPrice } : l;
    }),
  };
}
export const toGive = lines => lines.map(l => ({ ...l, now: gotOf(l) - givenOf(l) })).filter(l => l.now > 0);

// What the parent pays when taking what is in the bag now. Money already paid
// for books still missing stays on the bag; once nothing is missing, any excess
// is given back (negative).
export function handoverMoney(bag, discount = 0) {
  const now = cents(toGive(bag.lines).reduce((s, l) => s + l.now * l.unitPrice, 0));
  const finishes = bag.lines.every(l => missingOf(l) === 0);
  const due = cents((bag.spent || 0) + now - discount - (bag.paid || 0));
  return { now, finishes, due, min: finishes ? due : Math.max(0, due) };
}

// ─── Putting in and taking out. Each returns { line, stock } where stock is the
// list of changes to apply, or null when nothing changes. ───
const move = (l, delta) => ({ productId: l.productId, delta, ...(l.variantId && { variantId: l.variantId }) });
export function putWhole(l, n = 1) {
  const add = Math.min(n, l.quantity - gotOf(l));
  if (add <= 0) return null;
  // Books of the set already in the bag stay counted only up to what is left.
  return { line: { ...l, whole: (l.whole || 0) + add }, stock: l.productId ? [move(l, -add)] : [] };
}

export function putPart(l, id) {
  if (!missingParts(l).includes(id)) return null;
  return { line: { ...l, partsGot: { ...l.partsGot, [id]: (l.partsGot?.[id] || 0) + 1 } }, stock: [{ productId: id, delta: -1 }] };
}

// Empties the line, except what the parent already took.
export function takeOut(l) {
  const stock = [];
  const whole = (l.whole || 0) - (l.givenWhole || 0);
  if (whole > 0 && l.productId) stock.push(move(l, whole));
  const partsGot = {};
  (l.parts || []).forEach(id => {
    const back = (l.partsGot?.[id] || 0) - (l.givenSets || 0);
    if (back > 0) stock.push({ productId: id, delta: back });
    if (l.givenSets) partsGot[id] = l.givenSets;
  });
  if (whole <= 0 && !stock.length) return null;
  return { line: { ...l, whole: l.givenWhole || 0, partsGot }, stock };
}

// A sale of this bag was erased: it never happened, so its money leaves the bag
// too, on the day it was written. Without any sale left the bag is cancelled:
// what the parent had taken went back to stock with the sale, the rest goes now.
export function eraseSale(bag, total, last, by) {
  let left = last ? bag.spent || 0 : total;
  const paid = cents((bag.paid || 0) - left);
  const spent = cents((bag.spent || 0) - left);
  let payments = [...(bag.payments || [])];
  for (let i = payments.length - 1; i >= 0 && left > 0; i--) {
    const off = Math.min(left, Math.max(0, payments[i].amount));
    payments[i] = { ...payments[i], amount: cents(payments[i].amount - off) };
    left = cents(left - off);
  }
  payments = payments.filter(p => p.amount);
  if (!last) return { data: { paid, spent, payments }, stock: [] };
  if (paid <= 0) payments = [];
  else payments.push({ amount: -paid, at: Date.now(), by, kind: 'refund' });
  return {
    data: { status: 'cancelled', paid: 0, spent: 0, discount: 0, payments, lines: bag.lines.map(l => ({ ...l, whole: 0, partsGot: {}, givenWhole: 0, givenSets: 0 })) },
    stock: bag.lines.flatMap(l => takeOut(l)?.stock || []),
  };
}

// Ticked by hand, without scanning. For a set: its books when the shop has them
// and no sealed pack, otherwise the sealed pack.
export function fillAll(l, stockOf) {
  if (!missingOf(l)) return null;
  const loose = missingParts(l);
  const useBooks = l.parts?.length > 0 && (stockOf(l.productId) < missingOf(l)) && loose.every(id => stockOf(id) > 0);
  const stock = [];
  let line = l;
  if (useBooks) {
    for (const id of l.parts) {
      for (let r = putPart(line, id); r; r = putPart(line, id)) { line = r.line; stock.push(...r.stock); }
    }
    return { line, stock };
  }
  if (l.parts?.some(id => (l.partsGot?.[id] || 0) > setsGot(l))) {
    const out = takeOut(l);
    if (out) { line = out.line; stock.push(...out.stock); }
  }
  const put = putWhole(line, line.quantity);
  return put && { line: put.line, stock: [...stock, ...put.stock] };
}

// A scan puts one article in the bag (`units`: a whole box). Which line is it for?
// `variantId`: the color scanned, when its code says it (online orders).
export function scanInto(lines, productId, units = 1, variantId = null) {
  const same = l => l.productId === productId && (!l.variantId || !variantId || l.variantId === variantId);
  const known = lines.findIndex(l => same(l) && missingOf(l) > 0);
  if (known >= 0) {
    const l = lines[known];
    // Loose books of this set would be left over: they go back first.
    const n = Math.min(units, missingOf(l));
    const loose = l.parts?.some(id => (l.partsGot?.[id] || 0) > setsGot(l)) && l.quantity - gotOf(l) <= n;
    if (loose) {
      const out = takeOut(l);
      const put = putWhole(out.line, n);
      return { index: known, line: put.line, stock: [...out.stock, ...put.stock], count: n };
    }
    return { index: known, count: n, ...putWhole(l, n) };
  }
  const part = lines.findIndex(l => missingParts(l).includes(productId) && missingOf(l) > 0);
  if (part >= 0) return { index: part, count: 1, ...putPart(lines[part], productId) };
  const already = lines.some(l => same(l) || l.parts?.includes(productId));
  if (!already && lines.some(l => l.productId === productId)) return { error: 'color' };
  return { error: already ? 'already' : 'wrong' };
}

const time = d => d?.seconds ?? Infinity;

// One waiting line for the shop's bags and the online orders: whoever asked first.
// Between bags the ticket number decides, so a bag never waits longer than a
// later number.
function inLine(bags, orders) {
  let first = Infinity;
  const rows = [...bags].sort((a, b) => a.number - b.number).reverse()
    .map(b => { first = Math.min(first, b.number ? time(b.createdAt) : 0); return [first, b]; }).reverse();
  return [...rows, ...orders.map(o => [time(o.createdAt), o])].sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0])).map(r => r[1]);
}

// Shares the stock between the bags and the online orders (`online: true`, see
// lib/orders.js). Gives for each one what it still can't have, and for each
// product what must be bought.
export function planBags(bags, products, orders = [], variants = []) {
  const byId = new Map(products.map(p => [p.id, p]));
  const left = new Map(products.map(p => [p.id, Math.max(0, p.totalStock || 0)]));
  const colors = new Map(orders.length ? variants.map(v => [v.id, byId.has(v.productId) ? Math.max(0, variantStock(byId.get(v.productId), v)) : 0]) : []);
  const waiting = new Map(); // bag id → lines it can't have
  const needs = new Map();
  const open = inLine(bags.filter(b => ['open', 'taken'].includes(bagState(b))), orders);
  for (const bag of open) {
    const lacks = [];
    for (const l of bag.lines) {
      let miss = missingOf(l);
      if (!miss) continue;
      const key = l.productId || `text:${flat(l.name)}`;
      const need = needs.get(key) || { key, product: byId.get(l.productId) || null, name: byId.get(l.productId)?.name || l.name, book: l.book, need: 0, have: 0, short: 0, bags: [] };
      need.need += miss;
      const wanted = miss;
      const take = id => { const n = Math.min(miss, left.get(id) || 0, l.variantId && colors.has(l.variantId) ? colors.get(l.variantId) : Infinity); left.set(id, (left.get(id) || 0) - n); if (l.variantId && colors.has(l.variantId)) colors.set(l.variantId, colors.get(l.variantId) - n); miss -= n; };
      // Someone looked on the shelf and it was not there: what the computer says
      // doesn't count until more comes in.
      const notThere = l.lost != null && (byId.get(l.productId)?.totalStock || 0) <= l.lost;
      if (l.productId && !notThere) take(l.productId);
      const loose = missingParts(l);
      while (miss > 0 && l.parts?.length && loose.every(id => (left.get(id) || 0) > 0)) {
        loose.forEach(id => left.set(id, left.get(id) - 1));
        miss -= 1;
      }
      if (l.have) miss = 0;
      need.have += wanted - miss;
      need.short += miss;
      need.bags.push({ id: bag.id, number: bag.number, online: !!bag.online, name: bag.name, schoolName: bag.schoolName, grade: bag.grade, quantity: wanted, ok: miss === 0 });
      needs.set(key, need);
      if (miss > 0 && (bag.online ? l.productId : l.book)) lacks.push(l);
    }
    waiting.set(bag.id, lacks);
  }
  return { waiting, needs: [...needs.values()] };
}

// An article that is not on the list, put straight in the bag.
export function putExtra(lines, product, units = 1) {
  const at = lines.findIndex(l => l.productId === product.id && l.extra);
  const stock = [{ productId: product.id, delta: -units }];
  if (at < 0) return { lines: [...lines, { ...newLine(product, { quantity: units }), extra: true, whole: units }], stock };
  return { lines: lines.map((l, i) => (i === at ? { ...l, quantity: l.quantity + units, whole: (l.whole || 0) + units } : l)), stock };
}

// "Code then quantity", like the caisse: how many of the last article are in.
export function setCount(l, n) {
  if (Object.values(l.partsGot || {}).some(Boolean)) return null;
  const quantity = l.extra ? Math.max(n, l.givenWhole || 0) : l.quantity;
  const whole = Math.max(l.givenWhole || 0, Math.min(n, quantity));
  const delta = (l.whole || 0) - whole;
  return { line: { ...l, quantity, whole }, stock: delta && l.productId ? [move(l, delta)] : [] };
}

export function groupOf(bag, waiting) {
  const s = bagState(bag);
  if (!bag.number && (s === 'open' || s === 'ready')) return 'now'; // being scanned, ticket not typed yet
  if (s !== 'open') return s;
  if (bag.closed) return 'short';
  return waiting.get(bag.id)?.length ? 'wait' : 'todo';
}

export function whatsappTo(phone, text) {
  let n = String(phone || '').replace(/\D/g, '').replace(/^00/, '');
  if (/^0\d{9}$/.test(n)) n = `212${n.slice(1)}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
