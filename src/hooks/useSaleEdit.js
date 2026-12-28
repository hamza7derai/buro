import { Timestamp, collection, doc, increment, runTransaction, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { moneyOf, stockDiff } from '../lib/editSale';
import { saleDay } from '../lib/stats';
import { useProducts } from './useProducts';

const SAME = ['status', 'total', 'paidAmount', 'dueAmount', 'discountGiven', 'creditUsed', 'invoiceNumber', 'clientId'];

// Saves a changed sale: articles, stock, money and client in one go. Its number
// and its time stay. Throws 'changed' if someone touched it meanwhile.
export function useSaleEdit() {
  const { moveStock } = useProducts();
  const { user, userData } = useAuth();
  return function saveEdit({ sale, items: before }, fields, items) {
    const ref = doc(db, 'sales', sale.id);
    const inside = collection(db, 'sales', sale.id, 'saleItems');
    return runTransaction(db, async tx => {
      const now = await tx.get(ref);
      if (!now.exists()) throw new Error('changed');
      const d = now.data();
      if (SAME.some(k => (d[k] ?? null) !== (sale[k] ?? null)) || (d.edits?.length || 0) !== (sale.edits?.length || 0)) throw new Error('changed');
      const ids = [...new Set([sale.clientId, fields.clientId].filter(Boolean))];
      const clients = await Promise.all(ids.map(id => tx.get(doc(db, 'clients', id))));

      const edit = { at: Timestamp.now(), by: userData?.displayName || user?.email || '', from: sale.total, to: fields.total };
      const next = { ...fields, ...moneyOf(sale, fields.total).fields, edits: [...(d.edits || []), edit] };
      tx.update(ref, { ...next, editedAt: serverTimestamp() });
      before.forEach(i => tx.delete(doc(inside, i.id)));
      items.forEach(i => tx.set(doc(inside), { ...i, saleId: sale.id }));
      stockDiff(before, items).forEach(g => moveStock(tx, g.lines, { type: g.type, refId: sale.id, ref: sale.saleNumber, note: 'Vente modifiée' }));
      ids.forEach((id, n) => {
        if (!clients[n].exists()) return;
        const was = id === sale.clientId; const is = id === fields.clientId;
        tx.update(doc(db, 'clients', id), { totalSpent: increment((is ? fields.total : 0) - (was ? sale.total : 0)), totalOrders: increment((is ? 1 : 0) - (was ? 1 : 0)) });
      });
      tx.delete(doc(db, 'dayStats', saleDay(sale))); // Analyses sums that day up again
      return { ...sale, ...next };
    });
  };
}
