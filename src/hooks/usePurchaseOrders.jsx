import { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
  collection, query, orderBy, onSnapshot,
  doc, setDoc, deleteDoc, serverTimestamp, updateDoc,
} from 'firebase/firestore';

export function usePurchaseOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'purchaseOrders'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, snap => {
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  // Format: BC-YYYY-MM-DD-NNN, sequenced per day from already-loaded orders
  // `more`: several orders made at once.
  function generateOrderNumber(more = 0) {
    const today = new Date();
    const prefix = `BC-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}-`;
    const todayCount = orders.filter(o => o.orderNumber?.startsWith(prefix)).length;
    return prefix + String(todayCount + 1 + more).padStart(3, '0');
  }

  const createPurchaseOrder = async (orderId, data) => {
    await setDoc(doc(db, 'purchaseOrders', orderId), data);
  };

  const updatePurchaseOrder = async (orderId, data) => {
    await setDoc(doc(db, 'purchaseOrders', orderId), data, { merge: true });
  };

  const deletePurchaseOrder = async (orderId) => {
    await deleteDoc(doc(db, 'purchaseOrders', orderId));
  };

  // For orders that will never be received here: the stock is left alone.
  const closePurchaseOrder = async (orderId) => {
    await updateDoc(doc(db, 'purchaseOrders', orderId), { status: 'clôturée', closedAt: serverTimestamp() });
  };

  return {
    orders, loading, generateOrderNumber,
    createPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, closePurchaseOrder,
  };
}
