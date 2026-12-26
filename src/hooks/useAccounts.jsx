import { useEffect, useState } from 'react';
import { collection, deleteField, doc, onSnapshot, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { saleDay } from '../lib/stats';
import { applyPart, isOpen, saleTime, sharePayment } from '../lib/accounts';

const newestFirst = (a, b) => saleTime(b) - saleTime(a);
const read = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));

// Every bon with something left to pay, all clients together.
export function useOpenBons() {
  const [state, setState] = useState({ bons: [], loading: true, failed: false });
  useEffect(() => onSnapshot(
    query(collection(db, 'sales'), where('dueAmount', '!=', 0)),
    snap => setState({ bons: read(snap).filter(isOpen), loading: false, failed: false }),
    err => { console.error(err); setState({ bons: [], loading: false, failed: true }); },
  ), []);
  return state;
}

export function useClientAccount(clientId) {
  const [sales, setSales] = useState(null);
  const [payments, setPayments] = useState([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const fail = err => { console.error(err); setFailed(true); };
    const stopSales = onSnapshot(query(collection(db, 'sales'), where('clientId', '==', clientId)), snap => setSales(read(snap).sort(newestFirst)), fail);
    const stopPayments = onSnapshot(query(collection(db, 'payments'), where('clientId', '==', clientId)), snap => setPayments(read(snap).sort(newestFirst)), fail);
    return () => { stopSales(); stopPayments(); };
  }, [clientId]);
  return { sales: sales || [], payments, loading: !sales && !failed, failed };
}

// A discount on an old bon changes the profit of its day: Analyses sums it up again.
const freshen = (tx, sales) => [...new Set(sales.map(saleDay))].forEach(id => tx.delete(doc(db, 'dayStats', id)));

// Settles several bons at once. The bons are read again inside the transaction:
// if one changed on another computer meanwhile, nothing is saved.
export async function payBons({ client, bons, discount, cash, by }) {
  return runTransaction(db, async tx => {
    const refs = bons.map(b => doc(db, 'sales', b.id));
    const fresh = [];
    for (const ref of refs) {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('changed');
      fresh.push({ id: ref.id, ...snap.data() });
    }
    if (fresh.some((s, i) => !isOpen(s) || s.dueAmount !== bons[i].dueAmount)) throw new Error('changed');

    const { due, left, parts } = sharePayment(fresh, discount, cash);
    const ref = doc(collection(db, 'payments'));
    const payment = {
      clientId: client.id,
      clientName: client.name,
      bons: fresh.map(s => ({ id: s.id, number: s.saleNumber, due: s.dueAmount })),
      parts, due, discount, amount: cash, left, by, status: 'done',
    };
    parts.forEach(p => {
      const sale = fresh.find(s => s.id === p.id);
      tx.update(doc(db, 'sales', p.id), { ...applyPart(sale, p), lastPaymentAt: serverTimestamp() });
    });
    freshen(tx, parts.filter(p => p.discount).map(p => fresh.find(s => s.id === p.id)));
    tx.set(ref, { ...payment, createdAt: serverTimestamp() });
    return { id: ref.id, ...payment };
  });
}

// For a mistake: the bons go back to what was due before this payment.
export async function cancelPayment(payment, by) {
  await runTransaction(db, async tx => {
    const ref = doc(db, 'payments', payment.id);
    const current = await tx.get(ref);
    if (!current.exists() || current.data().status === 'cancelled') throw new Error('changed');
    const sales = [];
    for (const part of payment.parts) {
      const snap = await tx.get(doc(db, 'sales', part.id));
      if (snap.exists()) sales.push([part, snap.data()]);
    }
    if (sales.some(([, s]) => s.status === 'refunded')) throw new Error('refunded');
    sales.forEach(([part, s]) => tx.update(doc(db, 'sales', part.id), { ...applyPart(s, part, -1), lastPaymentAt: deleteField() }));
    freshen(tx, sales.filter(([part]) => part.discount).map(([, s]) => s));
    tx.update(ref, { status: 'cancelled', cancelledBy: by, cancelledAt: serverTimestamp() });
  });
}
