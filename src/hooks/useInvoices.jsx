import { useEffect, useState } from 'react';
import { collection, deleteField, doc, getDoc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { invoiceId, invoiceNumber } from '../lib/invoices';

const counterRef = year => doc(db, 'counters', `invoices-${year}`);

export function useInvoices() {
  const [state, setState] = useState({ invoices: [], loading: true, failed: false });
  useEffect(() => onSnapshot(
    collection(db, 'invoices'),
    snap => setState({
      invoices: snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.id.localeCompare(a.id)),
      loading: false, failed: false,
    }),
    err => { console.error(err); setState({ invoices: [], loading: false, failed: true }); },
  ), []);
  return state;
}

// Last number used this year, or null when this app made none yet.
export async function lastInvoiceSeq(year) {
  const snap = await getDoc(counterRef(year));
  return snap.exists() ? snap.data().seq : null;
}

// Number, facture and bons are saved together, so a number is never skipped or
// used twice, and a bon is never on two factures.
export async function createInvoice({ invoice, client, sales, year, startAfter, by }) {
  return runTransaction(db, async tx => {
    const counter = await tx.get(counterRef(year));
    const seq = (counter.exists() ? counter.data().seq : startAfter) + 1;
    const ref = doc(db, 'invoices', invoiceId(seq, year));
    if ((await tx.get(ref)).exists()) throw new Error('number');
    for (const s of sales) {
      const snap = await tx.get(doc(db, 'sales', s.id));
      if (!snap.exists()) throw new Error('changed');
      const now = snap.data();
      if (now.invoiceId || now.status === 'refunded' || (now.discountGiven || 0) !== (s.discountGiven || 0)) throw new Error('changed');
    }
    const data = {
      ...invoice,
      number: invoiceNumber(seq, year), seq, year,
      clientId: client.id || null, clientName: client.name, clientICE: client.ice, clientAddress: client.address,
      paymentMethod: 'Espèce',
      sales: sales.map(s => ({ id: s.id, number: s.saleNumber })),
      status: 'done', by,
    };
    tx.set(counterRef(year), { seq, updatedAt: serverTimestamp() });
    tx.set(ref, { ...data, createdAt: serverTimestamp() });
    sales.forEach(s => tx.update(doc(db, 'sales', s.id), { invoiceId: ref.id, invoiceNumber: data.number }));
    if (client.id) tx.update(doc(db, 'clients', client.id), { invoiceName: client.name, ice: client.ice, address: client.address });
    return { id: ref.id, ...data };
  });
}

// The number stays used and the facture stays in the list. Its bons are free again.
export async function cancelInvoice(invoice, by) {
  await runTransaction(db, async tx => {
    const ref = doc(db, 'invoices', invoice.id);
    const now = await tx.get(ref);
    if (!now.exists() || now.data().status === 'cancelled') throw new Error('changed');
    const linked = [];
    for (const s of invoice.sales) {
      const snap = await tx.get(doc(db, 'sales', s.id));
      if (snap.exists() && snap.data().invoiceId === invoice.id) linked.push(s.id);
    }
    linked.forEach(id => tx.update(doc(db, 'sales', id), { invoiceId: deleteField(), invoiceNumber: deleteField() }));
    tx.update(ref, { status: 'cancelled', cancelledBy: by, cancelledAt: serverTimestamp() });
  });
}
