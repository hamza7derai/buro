import { cents } from './bags';
import { isMade } from './compose';
import { addDays, startOf } from './day';

// Analyses. Reading a year of sales article by article would be too slow, so each
// finished day is summed up once in /dayStats/{2026-12-26}:
//   sold, count     total and number of sales
//   p               { key: [units, value] }, key = product id, id~color, or a service id (srv_)
//   m               { product id: change of the stock that day }
//   k               { product id: units sold inside a pack made by the shop }
//   w               { product id: units given to someone who had to wait }
// Buy prices are not in it: they are the ones of today, so filling one in later
// corrects the past. Whoever changes an old sale deletes the summary of its day
// (`dayId`), and the page makes it again.

const two = n => String(n).padStart(2, '0');
export const dayId = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const saleDay = sale => dayId(sale.createdAt?.seconds ? new Date(sale.createdAt.seconds * 1000) : new Date());
export const dateOf = id => { const [y, m, d] = id.split('-').map(Number); return new Date(y, m - 1, d); };
export const FEE = 'fee';
const OTHER = 'other';
const add = (o, k, ...v) => { o[k] = v.map((n, i) => (o[k]?.[i] || 0) + n); };

// `sales` with `items` = { saleId: [...] }; `waited(move)` tells if the bag or the
// order was already there on an earlier day.
export function sumUp(sales, items, moves, waited) {
  const p = {}; const m = {}; const w = {};
  const k = {}; // units that left inside a pack made by the shop
  const kept = sales.filter(s => s.status !== 'refunded');
  let sold = 0;
  kept.forEach(s => {
    const list = items[s.id] || [];
    const net = (s.total || 0) - (s.discountGiven || 0);
    sold += net;
    const full = list.reduce((t, i) => t + (i.totalPrice || 0), 0);
    const share = full ? net / full : 1; // the discount of the sale, shared out
    list.forEach(i => {
      const value = (i.totalPrice || 0) * share;
      const units = (i.quantity || 0) * (i.units || 1);
      if (i.made) (i.components || []).forEach(c => { k[c.productId] = (k[c.productId] || 0) + units * (c.quantity || 1); });
      if (i.components?.length && !i.made) i.components.forEach(c => add(p, c.productId, units * (c.quantity || 1), value / i.components.length));
      else add(p, i.productId ? `${i.productId}${i.variantId ? `~${i.variantId}` : ''}` : i.serviceId || (i.name === 'Livraison' ? FEE : OTHER), units, value);
    });
  });
  moves.forEach(x => {
    if (!x.productId || !x.delta) return;
    m[x.productId] = (m[x.productId] || 0) + x.delta;
    if (['bag', 'order'].includes(x.type) && x.delta < 0 && waited(x)) w[x.productId] = (w[x.productId] || 0) - x.delta;
  });
  Object.values(p).forEach(v => { v[1] = cents(v[1]); });
  return { sold: cents(sold), count: kept.length, p, m, w, k };
}

// ─── Periods ───
const monthName = d => d.toLocaleDateString('fr-FR', { month: 'long' });
const short = (d, opt) => d.toLocaleDateString('fr-FR', opt).replace('.', '').replace(/^./, c => c.toUpperCase());
const cap = s => s.replace(/^./, c => c.toUpperCase());

// The period `back` steps ago and the one before it: { title, before, bars }, each
// bar with its days [from, to[ now and in the period before.
export function periodOf(kind, back, now = new Date()) {
  const today = startOf(now);
  if (kind === 'week') {
    const monday = addDays(today, -((today.getDay() + 6) % 7) - 7 * back);
    const bars = [0, 1, 2, 3, 4, 5, 6].map(i => ({ label: short(addDays(monday, i), { weekday: 'short' }), from: addDays(monday, i), to: addDays(monday, i + 1), oldFrom: addDays(monday, i - 7), oldTo: addDays(monday, i - 6) }));
    return { title: back ? `Semaine du ${monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : 'Cette semaine', before: back ? "La semaine d'avant" : 'La semaine dernière', bars };
  }
  if (kind === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth() - back, 1);
    const old = new Date(first.getFullYear(), first.getMonth() - 1, 1);
    const at = (d, n) => new Date(d.getFullYear(), d.getMonth(), n);
    const end = d => new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const last = addDays(end(first), -1).getDate();
    const bars = [[1, 8], [8, 15], [15, 22], [22, 0]].map(([a, b]) => ({ label: `${a}-${b ? b - 1 : last}`, from: at(first, a), to: b ? at(first, b) : end(first), oldFrom: at(old, a), oldTo: b ? at(old, b) : end(old) }));
    return { title: `${cap(monthName(first))} ${first.getFullYear()}`, before: cap(monthName(old)), bars };
  }
  // School year: from March, when the next rentrée starts to be prepared.
  const y = today.getFullYear() - (today.getMonth() < 2 ? 1 : 0) - back;
  const bars = Array.from({ length: 12 }, (_, i) => ({ label: short(new Date(y, 2 + i, 1), { month: 'short' }), from: new Date(y, 2 + i, 1), to: new Date(y, 3 + i, 1), oldFrom: new Date(y - 1, 2 + i, 1), oldTo: new Date(y - 1, 3 + i, 1) }));
  return { title: `Année scolaire ${y}-${y + 1}`, before: `Année ${y - 1}-${y}`, bars };
}

// `days`: { id: summary }. Adds the days of [from, to[.
export function sumDays(days, from, to) {
  const all = { sold: 0, count: 0, p: {} };
  for (let d = from; d < to; d = addDays(d, 1)) {
    const x = days[dayId(d)];
    if (!x) continue;
    all.sold += x.sold; all.count += x.count;
    Object.entries(x.p || {}).forEach(([k, v]) => add(all.p, k, ...v));
  }
  all.sold = cents(all.sold);
  return all;
}

// The same length of the period before: on the 26th, the month before is counted
// until its 26th.
export function sameSpan(period, now = new Date()) {
  const today = addDays(startOf(now), 1);
  const start = period.bars[0].from; const old = period.bars[0].oldFrom;
  const end = period.bars.at(-1).to; const oldEnd = period.bars.at(-1).oldTo;
  if (end <= today) return { from: old, to: oldEnd, whole: true };
  const n = Math.round((today - start) / 86400000);
  const to = addDays(old, n);
  return { from: old, to: to < oldEnd ? to : oldEnd, whole: false };
}

// ─── What earns ───
// groupOf(key) → name, costOf(key) → buy price of one, 0 when unknown.
export function rank(p, groupOf, costOf) {
  const groups = new Map();
  let unknown = 0;
  let gain = 0;
  Object.entries(p).forEach(([k, [units, value]]) => {
    const name = groupOf(k);
    const g = groups.get(name) || { name, sold: 0, gain: 0, unknown: 0 };
    const cost = k === FEE ? 0 : costOf(k);
    g.sold += value;
    if (k === FEE || cost > 0) { g.gain += value - units * cost; gain += value - units * cost; } else { g.unknown += value; unknown += value; }
    groups.set(name, g);
  });
  return { gain: cents(gain), unknown: cents(unknown), groups: [...groups.values()].map(g => ({ ...g, sold: cents(g.sold), gain: cents(g.gain), unknown: cents(g.unknown) })).filter(g => g.sold || g.gain).sort((a, b) => b.gain - a.gain || b.sold - a.sold) };
}

// ─── What sleeps ───
// The last rentrée that is over (from July; October = over).
export function lastRentree(now = new Date()) {
  const y = now.getFullYear() - (now.getMonth() < 9 ? 1 : 0);
  return { from: new Date(y, 6, 1), to: new Date(y, 9, 1), year: y };
}
export const sixMonthsAgo = (now = new Date()) => { const d = startOf(now); const m = new Date(d.getFullYear(), d.getMonth() - 6, 1); return new Date(m.getFullYear(), m.getMonth(), Math.min(d.getDate(), new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate())); };

// Last day each product was sold, or put in a bag.
export function lastSold(days) {
  const last = new Map();
  Object.keys(days).sort().forEach(id => {
    Object.entries(days[id].p || {}).forEach(([k, [units]]) => { if (units > 0) last.set(k.split('~')[0], id); });
    Object.entries(days[id].k || {}).forEach(([k, units]) => { if (units > 0) last.set(k, id); });
  });
  return last;
}

// Supplies: nothing for 6 months. Manuels sell once a year: nothing since the last
// rentrée started. A product is judged only when the app has known it long enough.
export function sleeping(products, days, costOf, firstDay, now = new Date()) {
  const last = lastSold(days);
  const limits = { manuel: lastRentree(now).from, other: sixMonthsAgo(now) };
  const known = { manuel: firstDay <= limits.manuel, other: firstDay <= limits.other };
  const list = products.filter(p => !isMade(p) && (p.totalStock || 0) > 0 && p.countedAt).flatMap(p => {
    const kind = p.isManuel ? 'manuel' : 'other';
    const since = limits[kind];
    if (!known[kind] || (p.createdAt?.seconds && p.createdAt.seconds * 1000 > since)) return [];
    const id = last.get(p.id);
    if (id && dateOf(id) >= since) return [];
    const cost = costOf(p.id);
    return [{ product: p, last: id || null, stock: p.totalStock, value: cents(cost * p.totalStock), noCost: !cost }];
  }).sort((a, b) => b.value - a.value || b.stock - a.stock);
  return { list, total: cents(list.reduce((t, x) => t + x.value, 0)), known, limits };
}

// ─── The next rentrée ───
// Days without stock and units people waited for, from July to September. The
// stock of a past day = today's, minus everything that moved since.
export function toPlan(products, days, stillWaiting, firstDay, now = new Date()) {
  const inside = now.getMonth() >= 6 && now.getMonth() < 9;
  const r = inside ? { from: new Date(now.getFullYear(), 6, 1), to: addDays(startOf(now), 1), year: now.getFullYear() } : lastRentree(now);
  if (firstDay >= r.to) return { ...r, known: false, list: [] };
  const byId = new Map(products.filter(p => !isMade(p)).map(p => [p.id, { product: p, stock: p.totalStock || 0, out: 0, waited: 0, sold: 0, counted: p.countedAt?.seconds ? p.countedAt.seconds * 1000 : Infinity }]));
  const start = Math.max(r.from, firstDay);
  for (let d = startOf(now); d >= start; d = addDays(d, -1)) {
    const x = days[dayId(d)] || {};
    if (d < r.to) {
      if (d.getDay() !== 0) byId.forEach(v => { if (v.stock <= 0 && v.counted <= addDays(d, 1).getTime()) v.out += 1; }); // closed on Sunday
      Object.entries(x.w || {}).forEach(([id, n]) => { const v = byId.get(id); if (v) v.waited += n; });
      Object.entries(x.p || {}).forEach(([k, [n]]) => { const v = byId.get(k.split('~')[0]); if (v) v.sold += n; });
      Object.entries(x.k || {}).forEach(([id, n]) => { const v = byId.get(id); if (v) v.sold += n; });
    }
    Object.entries(x.m || {}).forEach(([id, n]) => { const v = byId.get(id); if (v) v.stock -= n; });
  }
  stillWaiting.forEach((n, id) => { const v = byId.get(id); if (v) v.waited += n; });
  const round = n => (n > 50 ? Math.ceil(n / 10) * 10 : Math.ceil(n / 5) * 5);
  const list = [...byId.values()].filter(v => v.waited > 0 || (v.out > 0 && v.sold > 0)).map(v => ({ ...v, more: round(v.waited) })).sort((a, b) => b.waited - a.waited || b.out - a.out);
  return { ...r, known: true, list };
}
