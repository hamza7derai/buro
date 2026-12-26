import { cents, givenOf, gotOf, missingOf, newLine, takeOut, whatsappTo } from './bags';
import { formatPrice } from './pricing';

// An online order, from the call to the money. Its `lines` work like the lines of
// a bag (lib/bags.js), plus:
//   key, item      which line, and which entry of `items` it comes from
//   ratio          discount of the pack (0.9 = 10 % off)
//   asked          the article of the list the parent replaced
//   later          the client takes the rest without waiting for this one
//   lost           not found on the shelf (the stock the computer said then)
//   have           someone checked: we have it, though it was never counted
// `items` is what the client reads on his page: rebuilt by `withItems`.

export const orderCode = o => (o.number ? `W${String(o.number).padStart(2, '0')}` : '');
export const nameOf = l => [l.name, l.variantLabel].filter(Boolean).join(' ');
export const isHome = o => o.deliveryMethod !== 'pickup';
export const isActive = o => ['pending', 'confirmed', 'preparing', 'shipping'].includes(o.status);

export function linesOf(order, products) {
  if (order.lines) return order.lines;
  const byId = new Map(products.map(p => [p.id, p]));
  // Accepted before this page existed: its articles already left the stock.
  const got = q => (order.stockTaken ? { whole: q, ...(order.status === 'delivered' && { givenWhole: q }) } : {});
  return (order.items || []).flatMap((item, i) => {
    const times = item.quantity || 1;
    const line = (key, d, more) => ({ ...newLine(byId.get(d.productId), { quantity: d.quantity, unitPrice: d.unitPrice || 0, name: d.name }), productId: d.productId || null, name: d.name || byId.get(d.productId)?.name || 'Article', key, item: i, ...more, ...got(d.quantity) });
    if (!item.components) return [line(`${i}`, { ...item, quantity: times }, { variantId: item.variantId || null, variantLabel: item.variantLabel || '' })];
    const sum = item.components.reduce((s, c) => s + (c.quantity || 1) * (c.unitPrice || 0), 0);
    const typed = item.typedLines || [];
    const priced = sum + typed.reduce((s, t) => s + (t.quantity || 1) * (t.unitPrice || 0), 0);
    // Older orders don't say the price of the articles typed by hand.
    const rest = typed.length && !typed.some(t => t.unitPrice) ? cents((item.unitPrice || 0) - sum) : 0;
    const ratio = !rest && priced > 0 ? Math.min(1, (item.unitPrice || 0) / priced) : 1;
    return [
      ...item.components.map((c, j) => line(`${i}-${j}`, { ...c, quantity: times * (c.quantity || 1) }, { variantId: c.variantId || null, ratio, ...(c.asked && { asked: c.asked }) })),
      ...typed.map((t, j) => line(`${i}-t${j}`, { ...t, quantity: times * (t.quantity || 1), unitPrice: t.unitPrice || (j === 0 && rest > 0 ? cents(rest / (t.quantity || 1)) : 0) }, { ratio })),
    ];
  });
}

export const priceOf = (l, n = l.quantity) => n * (l.unitPrice || 0) * (l.ratio ?? 1);
export const goodsOf = lines => cents(lines.reduce((s, l) => s + priceOf(l), 0));

// The order with its lines, and the entries the client reads built from them.
export function withItems(order, lines) {
  const items = [];
  const next = [];
  const old = order.items || [];
  [...new Set(lines.map(l => l.item))].forEach(at => {
    const mine = lines.filter(l => l.item === at);
    const was = old[at];
    const total = goodsOf(mine);
    if (was?.components) {
      items.push({
        ...was, quantity: 1, unitPrice: total, totalPrice: total, lines: mine.length,
        components: mine.filter(l => l.productId).map(l => ({ productId: l.productId, variantId: l.variantId || null, quantity: l.quantity, unitPrice: l.unitPrice, name: nameOf(l), ...(l.asked && { asked: l.asked }) })),
        typedLines: mine.filter(l => !l.productId).map(l => ({ name: l.name, quantity: l.quantity, unitPrice: l.unitPrice })),
      });
    } else {
      const l = mine[0];
      items.push({ productId: l.productId, variantId: l.variantId || null, name: l.name, variantLabel: l.variantLabel || '', image: l.productId === was?.productId ? was?.image || '' : l.image || '', quantity: l.quantity, unitPrice: l.unitPrice, totalPrice: total });
    }
    next.push(...mine.map(l => ({ ...l, item: items.length - 1 })));
  });
  const subtotal = goodsOf(lines);
  return { lines: next, items, itemsCount: next.reduce((s, l) => s + l.quantity, 0), subtotal, total: cents(subtotal + (order.feesPaid || 0) + (order.deliveryFee || 0)) };
}

const left = l => l.quantity - givenOf(l);
export const restOf = lines => lines.filter(l => left(l) > 0);
// What goes in the box this time.
export const nowOf = lines => restOf(lines).filter(l => !l.later || gotOf(l) > givenOf(l));
export const allIn = lines => { const now = nowOf(lines); return now.length > 0 && now.every(l => missingOf(l) === 0); };
export const isLost = (o, l) => l.lost != null && !l.later && !o.hold && missingOf(l) > 0;

// What to do next: call, pack, ready, wait. `lacks`: the lines the stock can't give.
export function stepOf(order, lacks) {
  if (!isActive(order)) return 'done';
  if (order.status === 'pending' || order.lines.some(l => isLost(order, l))) return 'call';
  if (order.hold) return lacks.length ? 'wait' : 'call';
  return order.readyAt && allIn(order.lines) ? 'ready' : 'pack';
}

// Money for what leaves now: the articles in the box and the delivery.
export function moneyNow(order) {
  const given = order.lines.map(l => ({ ...l, now: gotOf(l) - givenOf(l) })).filter(l => l.now > 0);
  const full = cents(given.reduce((s, l) => s + l.now * (l.unitPrice || 0), 0));
  const goods = cents(given.reduce((s, l) => s + priceOf(l, l.now), 0));
  const fee = order.deliveryFee || 0;
  return { given, full, goods, discount: cents(full - goods), fee, due: cents(goods + fee) };
}

export const emptyAll = lines => {
  const outs = lines.map(l => takeOut(l));
  return { lines: lines.map((l, i) => outs[i]?.line || l), stock: outs.flatMap(o => o?.stock || []) };
};

const list = lines => lines.map(nameOf).join(', ');
const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const isToday = t => new Date(t).toDateString() === new Date().toDateString();
export const when = t => (isToday(t) ? hour(t) : `${new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${hour(t)}`);

// The one thing worth knowing about an order in the list. tone: bad, good, info.
export function tagOf(order, step, lacks) {
  const n = lacks.length;
  const lost = order.lines.filter(l => isLost(order, l));
  const last = order.tries?.at(-1);
  if (step === 'call') {
    if (lost.length) return { text: `Pas trouvé : ${list(lost)}`, tone: 'bad' };
    if (last) return { text: `WhatsApp envoyé, ${when(last)}`, tone: 'info' };
    if (order.hold) return { text: order.waitBook === false ? "L'article est arrivé" : 'Son livre est arrivé', tone: 'good' };
    if (n) return { text: `${n} ${lacks.every(l => l.book) ? 'livre' : 'article'}${n > 1 ? 's' : ''} manque${n > 1 ? 'nt' : ''}`, tone: 'bad' };
    return null;
  }
  if (step === 'wait') return { text: `Attend : ${list(lacks)}`, tone: 'bad' };
  if (step === 'ready') return order.missedAt ? { text: `Client absent, ${when(order.missedAt)}`, tone: 'bad' } : null;
  if (step === 'pack') {
    const short = lacks.filter(l => !l.later);
    if (short.length) return { text: `Manque : ${list(short)}`, tone: 'bad' };
    const now = nowOf(order.lines);
    const inside = now.filter(l => missingOf(l) === 0).length;
    return inside ? { text: `${inside} sur ${now.length}`, tone: 'info' } : null;
  }
  return null;
}

export const titleOf = order => {
  const lists = (order.items || []).filter(i => i.components);
  const others = (order.items || []).length - lists.length;
  if (!lists.length) return `${order.lines.length} article${order.lines.length > 1 ? 's' : ''}`;
  return [lists.map(i => i.name).join(', '), others > 0 && `${others} autre${others > 1 ? 's' : ''}`].filter(Boolean).join(' et ');
};

// What to write to the client, ready to send.
export function messageFor(order, step, lacks) {
  const hi = `Bonjour ${order.clientName}, c'est la librairie younasser.`;
  const code = orderCode(order) || order.orderNumber;
  let text;
  if (step === 'ready') text = isHome(order) ? `Votre commande ${code} est prête, on vous la livre. À payer : ${formatPrice(moneyNow(order).due)}.` : `Votre commande ${code} est prête au magasin. À payer : ${formatPrice(moneyNow(order).due)}.`;
  else if (step === 'call' && order.hold) text = `Ce que vous attendiez est arrivé (commande ${code}). On vous prépare tout ?${order.sales?.length ? ` À payer : ${formatPrice(order.total - order.sales.reduce((t, s) => t + s.total, 0))}${order.deliveryFee ? ', livraison comprise' : ''}.` : ''}`;
  else if (step === 'call') text = `On a reçu votre commande ${code}, total ${formatPrice(order.total)}.${lacks.length ? ` Pour le moment il manque : ${list(lacks)}. Voulez-vous attendre, ou prendre le reste maintenant ?` : ' Vous confirmez ?'}`;
  else if (step === 'wait') text = `Pour votre commande ${code}, on attend encore : ${list(lacks)}. On vous écrit dès que c'est là.`;
  else text = `Votre commande ${code} est en préparation.`;
  return whatsappTo(order.clientPhone, `${hi} ${text}`);
}
