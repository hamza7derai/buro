import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useProducts } from './useProducts';
import { buyPrice } from '../lib/productCosts';
import { newProduct } from '../lib/productSmart';
import { gotOf, totalsOf } from '../lib/purchases';

export function useArrivals() {
  const [state, setState] = useState({ arrivals: [], loading: true, failed: false });
  useEffect(() => onSnapshot(query(collection(db, 'arrivals'), orderBy('createdAt', 'desc')),
    s => setState({ arrivals: s.docs.map(d => ({ id: d.id, ...d.data() })), loading: false, failed: false }),
    err => { console.error(err); setState({ arrivals: [], loading: false, failed: true }); }), []);
  return state;
}

export function useArrival(id) {
  const [state, setState] = useState({ arrival: null, loading: true });
  useEffect(() => onSnapshot(doc(db, 'arrivals', id),
    s => setState({ arrival: s.exists() ? { id: s.id, ...s.data() } : null, loading: false }),
    err => { console.error(err); setState({ arrival: null, loading: false }); }), [id]);
  return state;
}

export const newArrivalId = () => doc(collection(db, 'arrivals')).id;
const problem = code => Object.assign(new Error(code), { code });

// An arrival is a draft while it is typed and counted. "Ajouter au stock" does it
// all in one transaction: stock, buy prices, sell prices, new products, order.
export function useArrivalActions() {
  const { user, userData } = useAuth();
  const { products, variantBarcodeIndex, moveStock, writePrices } = useProducts();
  const by = userData?.displayName || user?.email || '';
  const ref = id => doc(db, 'arrivals', id);

  const saveDraft = (id, data, isNew) => (isNew
    ? setDoc(ref(id), { ...data, status: 'draft', counts: {}, by, createdAt: serverTimestamp() })
    : updateDoc(ref(id), { ...data, updatedAt: serverTimestamp() }));
  const deleteDraft = id => deleteDoc(ref(id));
  // One field per line: the phone counts while the computer types.
  const setCount = (id, key, count) => updateDoc(ref(id), { [`counts.${key}`]: count });
  const setInvoice = (id, invoiceNumber) => updateDoc(ref(id), { invoiceNumber });

  const meta = (a, type) => ({ type, refId: a.id, ref: a.number || '', note: a.supplierName || '' });
  const moves = (lines, counts, sign) => lines.map(l => ({ productId: l.productId, variantId: l.variantId || null, delta: sign * gotOf(l, counts) })).filter(l => l.productId && l.delta);

  async function openOrder(tx, id) {
    if (!id) return null;
    const snap = await tx.get(doc(db, 'purchaseOrders', id));
    return snap.exists() ? { id, items: snap.data().items.map(i => ({ ...i })) } : null;
  }
  function writeOrder(tx, order, lines, counts, sign) {
    if (!order) return;
    lines.forEach(l => {
      const item = order.items[l.orderIndex] || order.items.find(i => i.productId && i.productId === l.productId);
      if (!item) return;
      item.quantityReceived = Math.max(0, (item.quantityReceived || 0) + sign * gotOf(l, counts));
      if (sign > 0) { item.productId = l.productId; item.isNewProduct = false; }
    });
    const any = order.items.some(i => i.quantityReceived > 0);
    tx.update(doc(db, 'purchaseOrders', order.id), {
      items: order.items, status: order.items.every(i => (i.quantityReceived || 0) >= (i.quantityOrdered || 0)) ? 'reçue' : any ? 'partielle' : 'envoyée',
      ...(sign > 0 && { receivedAt: serverTimestamp() }),
    });
  }

  // `prices`: price plans to apply (see pricePlan). `lines` already have a product,
  // or `isNew` with the id the product will get.
  const finish = (arrival, prices) => runTransaction(db, async tx => {
    const snap = await tx.get(ref(arrival.id));
    if (!snap.exists() || snap.data().status !== 'draft') throw problem('done');
    const counts = snap.data().counts || {};
    const back = arrival.kind === 'return';
    // An old bon: articles and prices only. Its stock is counted on the shelf.
    const old = !back && !!arrival.oldBon;
    const order = old ? null : await openOrder(tx, arrival.orderId);
    const now = Timestamp.fromDate(new Date());
    const lines = arrival.lines.map(l => ({ ...l, isNew: false, wasNew: !!l.isNew }));

    // The phone can scan the barcode of a line that has none.
    const barcodeOf = l => l.barcode || counts[l.key]?.barcode || (/^\d{12,13}$/.test(l.code || '') ? l.code : '');

    arrival.lines.forEach(l => {
      const got = gotOf(l, counts);
      const known = products.find(p => p.id === l.productId);
      if (l.isNew) {
        tx.set(doc(db, 'products', l.productId), {
          ...newProduct({ name: l.name, code: barcodeOf(l), price: l.sell || 0, quantity: old ? null : got, isVisible: false, ...(l.place || {}) }),
          ...(!old && { countedAt: serverTimestamp() }), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        if (!old) tx.set(doc(collection(db, 'stockMovements')), { productId: l.productId, variantId: null, name: l.name, variantLabel: '', delta: got, by, ...meta(arrival, 'receive'), createdAt: serverTimestamp() });
      } else if (!back && known && !known.barcode && !known.hasVariants && barcodeOf(l)) {
        tx.update(doc(db, 'products', l.productId), { barcode: barcodeOf(l) });
      }
      if (back || !(l.listPrice > 0)) return;
      const cost = buyPrice(l.listPrice, l.discount);
      const colors = l.variantId ? [l.variantId] : known?.hasVariants ? variantBarcodeIndex.filter(v => v.productId === l.productId).map(v => v.id) : [];
      tx.set(doc(db, 'productCosts', l.productId), {
        basePriceCost: cost, listPrice: l.listPrice, discount: l.discount || 0,
        offers: { [arrival.supplierId]: { listPrice: l.listPrice, discount: l.discount || 0, cost, code: l.code || '', at: now } },
        ...(colors.length && { variants: Object.fromEntries(colors.map(id => [id, cost])) }),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    });
    if (!old) moveStock(tx, moves(arrival.lines.filter(l => !l.isNew), counts, back ? -1 : 1), meta(arrival, back ? 'supplier_return' : 'receive'));
    prices.forEach(p => writePrices(tx, p));
    writeOrder(tx, order, lines, counts, 1);
    const { total, units, missingUnits, missingAmount } = totalsOf(lines, counts);
    const { id, ...data } = arrival; // eslint-disable-line no-unused-vars
    tx.update(ref(arrival.id), { ...data, lines, total, units, missingUnits, missingAmount, claim: missingUnits > 0 && !back && !old ? 'open' : null, status: 'done', by, doneAt: serverTimestamp() });
  });

  // The missing books came later, or will never come.
  const settle = (arrival, how) => runTransaction(db, async tx => {
    const snap = await tx.get(ref(arrival.id));
    if (snap.data()?.claim !== 'open' || snap.data().status !== 'done') throw problem('done');
    const { lines, counts } = { counts: {}, ...snap.data() };
    if (how === 'received') {
      const order = await openOrder(tx, arrival.orderId);
      const late = lines.map(l => ({ ...l, qty: l.qty - gotOf(l, counts) })).filter(l => l.qty > 0);
      moveStock(tx, moves(late, {}, 1), meta(arrival, 'receive'));
      writeOrder(tx, order, late, {}, 1);
    }
    tx.update(ref(arrival.id), { claim: how, settledAt: serverTimestamp(), settledBy: by });
  });

  // Typed by mistake: the stock goes back. Buy and sell prices stay as they are.
  const cancel = arrival => runTransaction(db, async tx => {
    const snap = await tx.get(ref(arrival.id));
    if (snap.data()?.status !== 'done') throw problem('done');
    const { lines, claim, counts: saved, oldBon } = snap.data();
    const counts = claim === 'received' ? {} : saved || {};
    const order = oldBon ? null : await openOrder(tx, arrival.orderId);
    if (!oldBon) moveStock(tx, moves(lines, counts, arrival.kind === 'return' ? 1 : -1), meta(arrival, 'receive_cancel'));
    writeOrder(tx, order, lines, counts, -1);
    tx.update(ref(arrival.id), { status: 'cancelled', claim: null, cancelledBy: by, cancelledAt: serverTimestamp() });
  });

  return { saveDraft, deleteDraft, setCount, setInvoice, finish, settle, cancel };
}
