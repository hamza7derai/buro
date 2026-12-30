import { getPrice } from '../lib/pricing';
import { soldInside } from '../lib/compose';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useProducts } from './useProducts';
import { bagCode, bagState, cents, eraseSale, gotOf, fillAll, handoverMoney, isStarted, numberKey, putExtra, scanInto, setCount, setsGot, takeOut, todayPrices, toGive, totalOf } from '../lib/bags';
import { nextTicketNumber } from '../lib/desk';

export function useBags(season) {
  const { products } = useProducts();
  const [state, setState] = useState({ bags: [], loading: true, failed: false });
  useEffect(() => onSnapshot(
    query(collection(db, 'bags'), where('season', '==', season)),
    s => setState({ bags: s.docs.map(d => ({ id: d.id, ...d.data() })).filter(b => !b.merged).sort((a, b) => a.number - b.number), loading: false, failed: false }),
    err => { console.error(err); setState({ bags: [], loading: false, failed: true }); },
  ), [season]);
  const bags = useMemo(() => state.bags.map(b => todayPrices(b, products)), [state.bags, products]);
  return { ...state, bags };
}

export function useBag(id) {
  const { products } = useProducts();
  const [state, setState] = useState({ bag: null, loading: true });
  useEffect(() => onSnapshot(doc(db, 'bags', id),
    s => setState({ bag: s.exists() ? { id: s.id, ...s.data() } : null, loading: false }),
    err => { console.error(err); setState({ bag: null, loading: false }); }), [id]);
  const bag = useMemo(() => todayPrices(state.bag, products), [state.bag, products]);
  return { ...state, bag };
}

// Everything that changes a bag reads it again first: two people can fill the
// same bag, or two desks take a new number, at the same time.
export function useBagActions() {
  const { user, userData } = useAuth();
  const { products, moveStock } = useProducts();
  const by = userData?.displayName || user?.email || '';

  // A number belongs to one bag. A list typed ahead from the pile and not started
  // gives its number to the bag really gathered.
  async function takeNumber(tx, season, number, id) {
    const key = doc(db, 'counters', numberKey(season, number));
    const snap = await tx.get(key);
    const other = snap.exists() && snap.data().bagId;
    let ahead = null;
    if (other && other !== id) {
      const o = await tx.get(doc(db, 'bags', other));
      if (o.exists() && o.data().status === 'open') {
        if (!id || isStarted(o.data())) throw new Error('used');
        ahead = o.ref;
      }
    }
    return () => {
      tx.set(key, { bagId: id });
      if (ahead) tx.update(ahead, { merged: true, number: null, lines: [], updatedAt: serverTimestamp() });
    };
  }

  // The number is typed at the end, from the paper ticket. It is there from the
  // start only for the lists of the pile.
  async function createBag(data) {
    return runTransaction(db, async tx => {
      const ref = doc(collection(db, 'bags'));
      if (data.number) {
        const key = doc(db, 'counters', numberKey(data.season, data.number));
        await takeNumber(tx, data.season, data.number, null);
        tx.set(key, { bagId: ref.id });
      }
      const bag = { ...data, number: data.number || null, status: 'open', closed: false, paid: 0, spent: 0, discount: 0, payments: [], createdBy: by };
      tx.set(ref, { ...bag, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return { id: ref.id, ...bag };
    });
  }

  // The bag is gathered: what is on the paper ticket is typed, the total printed.
  async function closeBag(id, info, advance) {
    return runTransaction(db, async tx => {
      const ref = doc(db, 'bags', id);
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().status === 'cancelled') throw new Error('gone');
      const bag = todayPrices({ id, ...snap.data() }, products);
      const take = await takeNumber(tx, bag.season, info.number, id);
      const data = {
        ...info, closed: true, lines: bag.lines, printedTotal: totalOf(bag), // what the paper says
        ...(advance > 0 && { paid: cents((bag.paid || 0) + advance), payments: [...(bag.payments || []), { amount: advance, at: Date.now(), by, kind: 'advance' }] }),
      };
      take();
      if (bag.number && bag.number !== info.number) tx.set(doc(db, 'counters', numberKey(bag.season, bag.number)), { bagId: null });
      tx.update(ref, { ...data, updatedAt: serverTimestamp() });
      return { ...bag, ...data };
    });
  }

  // fn(bag) → { data, stock } or throws
  const change = (id, fn) => runTransaction(db, async tx => {
    const ref = doc(db, 'bags', id);
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().status === 'cancelled') throw new Error('gone');
    const bag = todayPrices({ id, ...snap.data() }, products);
    const { data, stock = [], result } = fn(bag);
    const meta = { refId: id, ref: bag.number ? `Sac ${bagCode(bag.number)}` : 'Sac', note: bag.name || bag.schoolName || '' };
    const out = stock.filter(s => s.delta < 0);
    const back = stock.filter(s => s.delta > 0);
    if (out.length) moveStock(tx, out, { type: 'bag', ...meta });
    if (back.length) moveStock(tx, back, { type: 'bag_out', ...meta });
    tx.update(ref, { ...data, updatedAt: serverTimestamp() });
    return result;
  });

  const onLine = (id, index, key, fn) => change(id, bag => {
    const l = bag.lines[index];
    if (!l || (l.productId || l.name) !== key) throw new Error('changed');
    const r = fn(l);
    if (!r) throw new Error('nothing');
    const lines = r.line ? bag.lines.map((x, i) => (i === index ? r.line : x)) : bag.lines.filter((_, i) => i !== index);
    return { data: { lines }, stock: r.stock };
  });

  return {
    createBag, closeBag,
    scan: (id, productId, units = 1, piece = null) => change(id, bag => {
      const r = scanInto(bag.lines, productId, units, null, piece);
      const product = products.find(p => p.id === productId);
      // Without a list, everything scanned belongs in the bag.
      if (r.error && bag.free) {
        const e = putExtra(bag.lines, product, units, piece);
        return { data: { lines: e.lines }, stock: e.stock, result: { count: units, ...(piece && { line: e.lines.findLast(l => l.productId === productId) }) } };
      }
      if (r.error) throw new Error(r.error);
      return { data: { lines: bag.lines.map((x, i) => (i === r.index ? r.line : x)) }, stock: r.stock, result: { index: r.index, count: r.count, line: r.line } };
    }),
    addExtra: (id, product, units = 1, piece = null) => change(id, bag => {
      const e = putExtra(bag.lines, product, units, piece);
      return { data: { lines: e.lines }, stock: e.stock };
    }),
    setCount: (id, productId, n) => change(id, bag => {
      const at = bag.lines.findLastIndex(l => l.productId === productId);
      const r = at >= 0 && setCount(bag.lines[at], n);
      if (!r) throw new Error('nothing');
      return { data: { lines: bag.lines.map((x, i) => (i === at ? r.line : x)) }, stock: r.stock, result: r.line };
    }),
    fillLine: (id, index, key) => onLine(id, index, key, l => fillAll(l, pid => products.find(p => p.id === pid)?.totalStock || 0)),
    emptyLine: (id, index, key) => onLine(id, index, key, takeOut),
    // New product, quantity or price. What was in the bag goes back to the shelf
    // when the product changes.
    editLine: (id, index, key, next) => onLine(id, index, key, l => {
      const out = next.productId !== l.productId || gotOf(l) > next.quantity ? takeOut(l) : null;
      const base = out?.line || l;
      // A price typed by hand stays; otherwise the line follows the product.
      const normal = getPrice(products.find(p => p.id === next.productId)).price;
      return { line: { ...base, ...next, priceFixed: !!normal && next.unitPrice !== normal, oldPrice: null }, stock: out?.stock || [] };
    }),
    removeLine: (id, index, key) => onLine(id, index, key, l => ({ line: null, stock: takeOut(l)?.stock || [] })),
    addLine: (id, line) => change(id, bag => ({ data: { lines: [...bag.lines, line] } })),
    addPayment: (id, amount) => change(id, bag => ({
      data: { paid: cents((bag.paid || 0) + amount), payments: [...(bag.payments || []), { amount, at: Date.now(), by, kind: 'advance' }] },
    })),
    cancelBag: id => change(id, bag => {
      if (bag.spent) throw new Error('given');
      const outs = bag.lines.map(l => takeOut(l));
      return {
        data: {
          status: 'cancelled', lines: bag.lines.map((l, i) => outs[i]?.line || l), paid: 0,
          payments: bag.paid ? [...(bag.payments || []), { amount: -bag.paid, at: Date.now(), by, kind: 'refund' }] : bag.payments || [],
        },
        stock: outs.flatMap(o => o?.stock || []),
      };
    }),

    // After a sale of the bag was erased in Ventes (`total`), or from the bag itself
    // when its sale is already gone.
    saleErased: async (id, total) => {
      const rest = await getDocs(query(collection(db, 'sales'), where('bagId', '==', id)));
      if (!total && !rest.empty) throw new Error('sold');
      return change(id, bag => eraseSale(bag, total, rest.empty, by));
    },

    // The parent takes what is in the bag: it becomes a sale. The stock already
    // left when the bag was filled, so it doesn't move here.
    async handOver(id, { amount, discount = 0, desk, expected }) {
      const number = await nextTicketNumber(desk);
      const saleRef = doc(collection(db, 'sales'));
      return runTransaction(db, async tx => {
        const ref = doc(db, 'bags', id);
        const snap = await tx.get(ref);
        const bag = snap.exists() && todayPrices(snap.data(), products);
        if (!bag || bag.status === 'cancelled') throw new Error('gone');
        const money = handoverMoney(bag, discount);
        const given = toGive(bag.lines);
        if (!given.length || money.now !== expected) throw new Error('changed');
        if (amount < money.min || (money.finishes && amount !== money.due)) throw new Error('money');
        const total = cents(money.now - discount);
        const items = given.map(l => {
          const sets = setsGot(l) - (l.givenSets || 0);
          return {
            saleId: saleRef.id, productId: l.productId, variantId: null, name: l.name, variantLabel: '', barcode: '',
            kind: 'sale', quantity: l.now, units: 1, unitPrice: l.unitPrice, discountPercent: 0, totalPrice: cents(l.now * l.unitPrice),
            // Sold as separate books: a refund must put those back, not a sealed pack.
            ...(sets > 0 && sets === l.now && { components: l.parts.map(p => ({ productId: p, quantity: 1 })) }),
            ...soldInside(products, l.productId),
          };
        });
        const sale = {
          saleNumber: number, desk, cashierName: by, clientId: null, clientName: bag.name || (bag.number ? `Sac ${bagCode(bag.number)}` : 'CLIENT COMPTOIR'), clientPhone: bag.phone || '', clientICE: '', clientType: 'retail',
          subtotal: money.now, discountAmount: discount, discountPercent: money.now ? cents(discount / money.now * 100) : 0, total,
          paymentMethod: 'Espèce', paymentStatus: 'paid', paidAmount: total, dueAmount: 0, amountReceived: total, change: 0,
          itemsCount: items.reduce((s, i) => s + i.quantity, 0), status: 'completed', source: 'bag', bagId: id, bagNumber: bag.number,
        };
        tx.set(saleRef, { ...sale, createdAt: serverTimestamp() });
        items.forEach(i => tx.set(doc(collection(db, 'sales', saleRef.id, 'saleItems')), i));
        const lines = bag.lines.map(l => ({ ...l, givenWhole: l.whole || 0, givenSets: setsGot(l) }));
        const next = {
          lines, spent: cents((bag.spent || 0) + total), discount: cents((bag.discount || 0) + discount), paid: cents((bag.paid || 0) + amount),
          payments: amount ? [...(bag.payments || []), { amount, at: Date.now(), by, kind: 'handover' }] : bag.payments || [],
        };
        tx.update(ref, { ...next, takenAt: serverTimestamp(), updatedAt: serverTimestamp() });
        return { sale: { ...sale, id: saleRef.id }, items, bag: { id, ...bag, ...next }, state: bagState({ ...bag, ...next }) };
      });
    },
  };
}
