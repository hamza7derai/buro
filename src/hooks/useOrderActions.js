import { collection, deleteDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useProducts } from './useProducts';
import { cents, fillAll, givenOf, gotOf, missingOf, newLine, scanInto, setCount, setsGot, takeOut } from '../lib/bags';
import { allIn, emptyAll, isActive, isHome, linesOf, moneyNow, orderCode, restOf, withItems, nameOf } from '../lib/orders';
import { getPrice } from '../lib/pricing';
import { soldInside } from '../lib/compose';

// Everything that changes an online order reads it again first: two people can
// have the same one open.
export function useOrderActions() {
  const { user, userData } = useAuth();
  const { products, moveStock } = useProducts();
  const by = userData?.displayName || user?.email || '';
  const stockOf = id => products.find(p => p.id === id)?.totalStock || 0;

  // fn(order) → { data, lines, stock, result }, or throws. When `lines` change, so
  // do the prices and what the client reads.
  const change = (id, fn, also) => runTransaction(db, async tx => {
    const ref = doc(db, 'orders', id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('gone');
    const order = { id, ...snap.data() };
    order.lines = linesOf(order, products);
    if (!isActive(order)) throw new Error('gone');
    const r = fn(order);
    const data = { ...r.data };
    if (r.lines || r.data?.deliveryFee !== undefined) {
      Object.assign(data, withItems({ ...order, ...data }, r.lines || order.lines));
      // Something was taken out or added after the ticket: it is not ready any more.
      if (order.readyAt && data.readyAt === undefined && !allIn(data.lines)) data.readyAt = null;
      if (data.status === undefined && order.status !== 'pending') {
        const started = data.lines.some(l => gotOf(l) > givenOf(l));
        data.status = order.readyAt && data.readyAt !== null ? order.status : started ? 'preparing' : 'confirmed';
      }
    }
    const meta = { refId: id, ref: orderCode(order) || order.orderNumber, note: order.clientName || '' };
    const stock = r.stock || [];
    const out = stock.filter(s => s.delta < 0);
    const back = stock.filter(s => s.delta > 0);
    if (out.length) moveStock(tx, out, { type: 'order', ...meta });
    if (back.length) moveStock(tx, back, { type: 'order_cancel', ...meta });
    tx.update(ref, { ...data, updatedAt: serverTimestamp() });
    also?.(tx);
    return r.result ?? { ...order, ...data };
  });

  const onLine = (id, key, fn) => change(id, o => {
    const l = o.lines.find(x => x.key === key);
    if (!l) throw new Error('changed');
    const r = fn(l, o);
    if (!r) throw new Error('nothing');
    return { data: r.data, stock: r.stock, lines: r.line ? o.lines.map(x => (x.key === key ? r.line : x)) : o.lines.filter(x => x.key !== key) };
  });
  const put = l => ({ ...l, later: false, lost: null }); // it is here after all

  return {
    // ─── On the phone with the client ───
    setInfo: (id, info) => change(id, () => ({ data: info })),
    noAnswer: id => change(id, o => ({ data: { tries: [...(o.tries || []), Date.now()] } })),
    // The client said yes. `hold`: he waits for `lacking` and takes everything
    // together; otherwise the rest leaves now and `lacking` later.
    confirm: (id, { hold, lacking }) => change(id, o => {
      const wait = new Set(lacking);
      const lines = o.lines.map(l => (missingOf(l) > 0 ? { ...l, later: !hold && wait.has(l.key), lost: wait.has(l.key) ? l.lost ?? null : null } : l));
      const waited = o.lines.filter(l => wait.has(l.key));
      return { lines, data: { hold, waitBook: waited.every(l => l.book), tries: [], missedAt: null, status: lines.some(l => gotOf(l) > givenOf(l)) ? 'preparing' : 'confirmed', ...(!o.confirmedAt && { confirmedAt: serverTimestamp() }) } };
    }),
    haveIt: (id, key) => onLine(id, key, l => ({ line: { ...put(l), have: true } })),
    setQuantity: (id, key, n) => onLine(id, key, l => {
      if (n < Math.max(1, givenOf(l))) return null;
      const out = gotOf(l) > n ? takeOut(l) : null;
      return { line: { ...(out?.line || l), quantity: n }, stock: out?.stock };
    }),
    replace: (id, key, product, variant = null) => onLine(id, key, l => {
      if (givenOf(l)) return null;
      const base = newLine(product, { quantity: l.quantity, unitPrice: getPrice(product, variant).price });
      return { line: { ...base, key: l.key, item: l.item, ratio: l.ratio ?? 1, variantId: variant?.id || null, variantLabel: variant?.label || '', image: product.mainImage || '', asked: l.asked || nameOf(l) }, stock: takeOut(l)?.stock };
    }),
    // Kept aside in `dropped`, so it can be put back.
    drop: (id, key) => onLine(id, key, (l, o) => {
      if (givenOf(l) || o.lines.length < 2) return null;
      const out = takeOut(l);
      // Its place in `items` can move: a line put back alone becomes its own entry.
      const list = o.items?.[l.item]?.components ? o.items[l.item].name : null;
      return { line: null, stock: out?.stock, data: { dropped: [...(o.dropped || []), { ...(out?.line || l), later: false, lost: null, list }] } };
    }),
    restore: (id, key) => change(id, o => {
      const l = (o.dropped || []).find(x => x.key === key);
      if (!l) throw new Error('nothing');
      const { list, ...line } = l;
      const at = list ? o.items.findIndex(i => i.components && i.name === list) : -1;
      return { lines: [...o.lines, { ...line, item: at >= 0 ? at : 1000 + o.lines.length }], data: { dropped: o.dropped.filter(x => x.key !== key) } };
    }),
    add: (id, product, variant = null) => change(id, o => {
      const l = newLine(product, { unitPrice: getPrice(product, variant).price });
      return { lines: [...o.lines, { ...l, key: `n${Date.now().toString(36)}`, item: 1000 + o.lines.length, ratio: 1, variantId: variant?.id || null, variantLabel: variant?.label || '', image: product.mainImage || '' }] };
    }),

    // ─── Gathering ───
    scan: (id, productId, units, variantId, piece = null) => change(id, o => {
      const r = scanInto(o.lines, productId, units, variantId, piece);
      if (r.error) throw new Error(r.error);
      return { lines: o.lines.map((l, i) => (i === r.index ? put(r.line) : l)), stock: r.stock, result: { line: r.line, count: r.count } };
    }),
    setCount: (id, productId, n) => change(id, o => {
      const at = o.lines.findLastIndex(l => l.productId === productId);
      const r = at >= 0 && setCount(o.lines[at], n);
      if (!r) throw new Error('nothing');
      return { lines: o.lines.map((l, i) => (i === at ? put(r.line) : l)), stock: r.stock, result: r.line };
    }),
    fill: (id, key) => onLine(id, key, l => { const r = fillAll(l, stockOf); return r && { ...r, line: put(r.line) }; }),
    empty: (id, key) => onLine(id, key, takeOut),
    // The paper came back with everything ticked. What the client takes later stays out.
    fillEverything: id => change(id, o => {
      const stock = [];
      const lines = o.lines.map(l => { const r = !l.later && l.lost == null && fillAll(l, stockOf); if (!r) return l; stock.push(...r.stock); return put(r.line); });
      if (lines.every((l, i) => l === o.lines[i])) throw new Error('nothing');
      return { lines, stock };
    }),
    notFound: (id, key) => onLine(id, key, l => { const out = takeOut(l); return { line: { ...(out?.line || l), have: false, lost: Math.max(0, stockOf(l.productId)) }, stock: out?.stock }; }),
    ready: id => change(id, o => {
      if (!allIn(o.lines)) throw new Error('changed');
      return { data: { readyAt: serverTimestamp(), missedAt: null, status: 'shipping' } };
    }),
    unready: id => change(id, () => ({ data: { readyAt: null, status: 'preparing' } })),

    // ─── Leaving ───
    missed: id => change(id, () => ({ data: { missedAt: Date.now() } })),
    // The client has it and paid: it becomes a sale. The stock left when the box
    // was filled. What is still missing waits for the next time.
    async handOver(id, { expected, discount = 0 }) {
      const saleRef = doc(collection(db, 'sales'));
      let sale; let items;
      const order = await change(id, o => {
        const m = moneyNow(o);
        if (!o.readyAt || !m.given.length || m.due !== expected) throw new Error('changed');
        const trip = (o.sales || []).length + 1;
        const code = orderCode(o) || o.orderNumber;
        items = m.given.map(l => {
          const sets = setsGot(l) - (l.givenSets || 0);
          return {
            saleId: saleRef.id, productId: l.productId, variantId: l.variantId || null, name: l.name, variantLabel: l.variantLabel || '', barcode: '',
            kind: 'sale', quantity: l.now, units: 1, unitPrice: l.unitPrice, discountPercent: 0, totalPrice: cents(l.now * l.unitPrice),
            ...(sets > 0 && sets === l.now && { components: l.parts.map(p => ({ productId: p, quantity: 1 })) }),
            ...soldInside(products, l.productId),
          };
        });
        if (m.fee) items.push({ saleId: saleRef.id, productId: null, variantId: null, name: 'Livraison', variantLabel: '', barcode: '', kind: 'sale', quantity: 1, units: 1, unitPrice: m.fee, discountPercent: 0, totalPrice: m.fee });
        const off = cents(m.discount + discount);
        const total = cents(m.due - discount);
        const subtotal = cents(m.full + m.fee);
        sale = {
          saleNumber: trip > 1 ? `${code}-${trip}` : code, desk: null, cashierName: by, clientId: null, clientName: o.clientName || 'Client du site', clientPhone: o.clientPhone || '', clientICE: '', clientType: 'retail',
          subtotal, discountAmount: off, discountPercent: subtotal ? cents(off / subtotal * 100) : 0, total,
          paymentMethod: 'Espèce', paymentStatus: 'paid', paidAmount: total, dueAmount: 0, amountReceived: total, change: 0,
          itemsCount: m.given.reduce((s, l) => s + l.now, 0), status: 'completed', source: 'order', orderId: id,
        };
        const lines = o.lines.map(l => ({ ...l, givenWhole: l.whole || 0, givenSets: setsGot(l), later: false }));
        const rest = restOf(lines);
        return {
          lines,
          data: {
            sales: [...(o.sales || []), { id: saleRef.id, number: sale.saleNumber, total, at: Date.now() }],
            // A second trip is paid too.
            feesPaid: cents((o.feesPaid || 0) + m.fee), deliveryFee: rest.length && isHome(o) ? m.fee : 0, readyAt: null, missedAt: null, tries: [],
            ...(isHome(o) && { cashOut: cents((o.cashOut || 0) + total) }),
            ...(rest.length ? { status: 'confirmed', hold: true, waitBook: rest.every(l => l.book) } : { status: 'delivered', hold: false, deliveredAt: serverTimestamp() }),
          },
        };
      }, tx => { tx.set(saleRef, { ...sale, createdAt: serverTimestamp() }); items.forEach(i => tx.set(doc(collection(db, 'sales', saleRef.id, 'saleItems')), i)); });
      return { order, sale: { ...sale, id: saleRef.id }, items };
    },
    // The driver gave the money to the shop.
    cashIn: orders => runTransaction(db, async tx => {
      const refs = orders.map(o => doc(db, 'orders', o.id));
      const snaps = await Promise.all(refs.map(r => tx.get(r)));
      snaps.forEach((s, i) => { if (!s.exists() || (s.data().cashOut || 0) !== orders[i].cashOut) throw new Error('changed'); });
      refs.forEach(r => tx.update(r, { cashOut: 0 }));
    }),
    // Nothing given yet: the whole order. Otherwise only what was still to come.
    cancel: id => change(id, o => {
      const { lines, stock } = emptyAll(o.lines);
      const taken = lines.filter(l => givenOf(l) > 0).map(l => ({ ...l, quantity: givenOf(l) }));
      return taken.length
        ? { lines: taken, stock, data: { status: 'delivered', hold: false, readyAt: null, deliveryFee: 0, deliveredAt: serverTimestamp() } }
        : { lines, stock, data: { status: 'cancelled', hold: false, readyAt: null, cancelledAt: serverTimestamp() } };
    }),
    remove: id => deleteDoc(doc(db, 'orders', id)),
  };
}
