import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

// Each order is read by its own id. Nobody can list the orders of the shop.
export function useMyOrders(ids) {
  const [orders, setOrders] = useState({}); // id → order, or null when it is gone
  const key = ids.join();
  useEffect(() => {
    const stops = key.split(',').filter(Boolean).map(id => onSnapshot(doc(db, 'orders', id),
      s => setOrders(o => ({ ...o, [id]: s.exists() ? { id, ...s.data() } : null })),
      err => { console.error(err); setOrders(o => ({ ...o, [id]: null })); }));
    return () => stops.forEach(f => f());
  }, [key]);
  return { orders: ids.map(id => orders[id]).filter(Boolean), loading: ids.some(id => orders[id] === undefined) };
}
