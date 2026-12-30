import { cents } from './bags';

// What the dashboard says about one day. Pure: everything is given.

export const startOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const at = t => (t?.seconds ? t.seconds * 1000 : Date.now()); // not sent yet = now
export const between = (sales, from, to) => sales.filter(s => at(s.createdAt) >= from && at(s.createdAt) < to);

// Refunded sales don't count, returns and discounts given later are taken off.
export const soldOf = sales => cents(sales.filter(s => s.status !== 'refunded').reduce((t, s) => t + (s.total || 0) - (s.discountGiven || 0), 0));

// The cash of the day, one drawer for the shop.
//   caisse    what clients paid at the caisse (an account pays only a part)
//   bags      advances and pickups of the school bags, as written on each bag
//   site      online orders paid
//   accounts  old bons paid today
//   refunds   money given back
//   out       already counted in `site`, still with the driver
export function cashOf({ sales, payments, bags, refunded, out, from }) {
  const done = payments.filter(p => p.status !== 'cancelled');
  // A bon made today and paid later today: that part is in the payment.
  const later = new Map();
  done.forEach(p => (p.parts || []).forEach(x => later.set(x.id, (later.get(x.id) || 0) + x.cash)));
  const sum = list => cents(list.reduce((t, n) => t + n, 0));
  const caisse = sum(sales.filter(s => !['bag', 'order'].includes(s.source)).map(s => (s.paidAmount ?? s.total ?? 0) - (later.get(s.id) || 0)));
  const site = sum(sales.filter(s => s.source === 'order').map(s => s.total || 0));
  const inBags = sum(bags.flatMap(b => (b.payments || []).filter(p => p.at >= from).map(p => p.amount || 0)));
  const accounts = sum(done.map(p => p.amount || 0));
  const refunds = sum(refunded.map(s => (s.source === 'bag' || s.source === 'order' ? s.total || 0 : s.paidAmount ?? s.total ?? 0)));
  return { caisse, bags: inBags, site, accounts, refunds, out: cents(out), total: cents(caisse + inBags + site + accounts - refunds) };
}

// What left the shelves most, from the history of the stock: one read for the
// whole day, whatever the number of sales. A bag counts when it is filled.
const GONE = ['sale', 'bag', 'order', 'return', 'bag_out', 'order_cancel'];
export function bestOf(moves, n = 5) {
  const by = new Map();
  // A pack made by the shop counts as the pack, not as each thing inside.
  moves.filter(m => GONE.includes(m.type)).forEach(m => {
    const { id, name, delta } = m.pack || { id: m.productId, name: m.name, delta: m.delta };
    const x = by.get(id) || { productId: id, name, qty: 0 };
    x.qty -= delta;
    by.set(id, x);
  });
  return [...by.values()].filter(x => x.qty > 0).sort((a, b) => b.qty - a.qty).slice(0, n);
}

// Sold (discounts off) minus what it cost. `items`: { saleId: [...] }. Articles without a buy
// price are counted apart: they would look like pure profit.
export function profitOf(sales, items, costOf) {
  const kept = sales.filter(s => s.status !== 'refunded');
  let cost = 0; let unknown = 0; let unknownValue = 0;
  kept.forEach(s => (items[s.id] || []).forEach(i => {
    if (!i.productId && i.name === 'Livraison') return;
    const each = i.components?.length ? i.components.reduce((t, c) => t + costOf(c) * (c.quantity || 1), 0) : costOf(i);
    if (each > 0) cost += each * i.quantity * (i.units || 1);
    else { unknown += Math.abs(i.quantity); unknownValue += i.totalPrice || 0; }
  }));
  return { profit: cents(soldOf(sales) - unknownValue - cost), unknown };
}
