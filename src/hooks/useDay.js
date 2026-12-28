import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, onSnapshot, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { addDays, startOf } from '../lib/day';

const read = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

// Everything the dashboard reads about money. The past week is read once; only
// today is followed.
export function useDay() {
  const [today, setToday] = useState(() => startOf(new Date()));
  const [week, setWeek] = useState(null); // the 7 days before today
  const [live, setLive] = useState({});
  const [failed, setFailed] = useState(false);

  // The page can stay open all night.
  useEffect(() => {
    const timer = setInterval(() => setToday(t => (startOf(new Date()).getTime() === t.getTime() ? t : startOf(new Date()))), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const from = Timestamp.fromDate(today);
    const fail = err => { console.error(err); setFailed(true); };
    getDocs(query(collection(db, 'sales'), where('createdAt', '>=', Timestamp.fromDate(addDays(today, -7))), where('createdAt', '<=', Timestamp.fromDate(new Date(today.getTime() - 1))))).then(s => setWeek(read(s)), fail);
    const follow = (key, q) => onSnapshot(q, s => setLive(l => ({ ...l, [key]: read(s) })), fail);
    const stops = [
      follow('sales', query(collection(db, 'sales'), where('createdAt', '>=', from))),
      follow('refunded', query(collection(db, 'sales'), where('refundedAt', '>=', from))),
      follow('payments', query(collection(db, 'payments'), where('createdAt', '>=', from))),
      follow('moves', query(collection(db, 'stockMovements'), where('createdAt', '>=', from))),
      follow('out', query(collection(db, 'orders'), where('cashOut', '>=', 0.01))),
      follow('drafts', query(collection(db, 'drafts'), where('status', '==', 'suspended'))),
    ];
    return () => stops.forEach(f => f());
  }, [today]);

  return { today, week, live, failed, loading: !failed && (!week || !live.sales) };
}

// The articles of these sales, read only when asked and once per sale.
const kept = new Map();
const keyOf = s => `${s.id}/${s.edits?.length || 0}`; // changed since: read again
export function useSaleItems(sales, on) {
  const [, setCount] = useState(0);
  const missing = useMemo(() => (on ? sales.filter(s => !kept.has(keyOf(s))) : []), [sales, on]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!missing.length) return;
    let live = true;
    Promise.all(missing.map(async s => kept.set(keyOf(s), (await getDocs(collection(db, 'sales', s.id, 'saleItems'))).docs.map(d => d.data()))))
      .then(() => { if (live) { setFailed(false); setCount(n => n + 1); } }, err => { console.error(err); if (live) setFailed(true); });
    return () => { live = false; };
  }, [missing]);
  const ready = on && sales.every(s => kept.has(keyOf(s)));
  return { ready, failed, items: ready ? Object.fromEntries(sales.map(s => [s.id, kept.get(keyOf(s))])) : {} };
}
