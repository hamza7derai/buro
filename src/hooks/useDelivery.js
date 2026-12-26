import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { DELIVERY } from '../lib/delivery';

export function useDelivery() {
  const [prices, setPrices] = useState(DELIVERY);
  useEffect(() => onSnapshot(doc(db, 'settings', 'delivery'), s => setPrices({ ...DELIVERY, ...(s.exists() ? s.data() : {}) }), err => console.warn('delivery', err.code)), []);
  return prices;
}
