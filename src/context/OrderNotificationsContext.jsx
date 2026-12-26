import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, runTransaction, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { useProducts } from '../hooks/useProducts';
import { planBags } from '../lib/bags';
import { isActive, linesOf, orderCode, stepOf } from '../lib/orders';
import { currentSchoolYear } from '../lib/schoolLists';

// Every open online order, read once for the whole back office: the menu shows
// how many clients to call, Commandes and Sacs work from it.
const OrderNotificationsContext = createContext(null);
const OPEN = ['pending', 'confirmed', 'preparing', 'shipping'];

// Two-tone ascending chime (≈300ms total) for new-order alerts.
function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const tones = [
      { freq: 587.33, start: 0, dur: 0.15 },   // D5
      { freq: 880.00, start: 0.15, dur: 0.15 }, // A5
    ];
    tones.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
    });
    setTimeout(() => ctx.close(), 400);
  } catch {
    // Web Audio unavailable/blocked — fail silently.
  }
}

// W1, W2, W3... for the school year. A client can't take a number himself, so the
// first back office that sees the order gives it, the oldest order first.
async function giveNumbers(orders, season) {
  for (const o of orders) {
    await runTransaction(db, async tx => {
      const ref = doc(db, 'orders', o.id);
      const key = doc(db, 'counters', `web-${season.slice(0, 4)}`);
      const [order, last] = [await tx.get(ref), await tx.get(key)];
      if (!order.exists() || order.data().number) return;
      const n = (last.exists() ? last.data().seq : 0) + 1;
      tx.set(key, { seq: n });
      tx.update(ref, { number: n });
    });
  }
}

export function OrderNotificationsProvider({ children }) {
  const { isManager } = useAuth();
  const { products, variantBarcodeIndex } = useProducts();
  const [season] = useState(currentSchoolYear);
  const [docs, setDocs] = useState(null);
  const [failed, setFailed] = useState(false);
  const [bags, setBags] = useState([]);
  const [banner, setBanner] = useState(null);
  const [pulseKey, setPulseKey] = useState(0);
  const seen = useRef(null); // null until the first answer
  const numbering = useRef(false);

  useEffect(() => {
    if (!isManager) return; // helpers can't read online orders
    return onSnapshot(query(collection(db, 'orders'), where('status', 'in', OPEN)), snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.createdAt?.seconds ?? Infinity) - (b.createdAt?.seconds ?? Infinity));
      setDocs(all);
      setFailed(false);
      const fresh = all.filter(o => o.status === 'pending' && seen.current && !seen.current.has(o.id));
      seen.current = new Set([...(seen.current || []), ...all.map(o => o.id)]);
      if (fresh.length) {
        playNotificationChime();
        setBanner({ id: fresh[0].id, clientName: fresh[0].clientName || 'Client', total: fresh[0].total });
        setPulseKey(k => k + 1);
      }
      const todo = all.filter(o => !o.number);
      if (todo.length && !numbering.current && navigator.onLine) {
        numbering.current = true;
        giveNumbers(todo, season).catch(err => console.error(err)).finally(() => { numbering.current = false; });
      }
    }, err => { console.error(err); setFailed(true); });
  }, [isManager, season]);

  // The bags share the same stock: needed only while an order is open.
  const some = !!docs?.length;
  useEffect(() => {
    if (!some) return;
    return onSnapshot(query(collection(db, 'bags'), where('season', '==', season)), s => setBags(s.docs.map(d => ({ id: d.id, ...d.data() })).filter(b => !b.merged)), err => console.error(err));
  }, [some, season]);

  const { orders, confirmed } = useMemo(() => {
    const all = (docs || []).filter(isActive).map(o => ({ ...o, lines: linesOf(o, products) }));
    const row = o => ({ id: o.id, online: true, number: orderCode(o) || '…', name: o.clientName, createdAt: o.createdAt, lines: o.lines });
    const sure = all.filter(o => o.status !== 'pending').map(row);
    // An order still to confirm takes nothing from the others: it is only checked.
    const plan = all.length ? planBags(bags, products, sure, variantBarcodeIndex) : null;
    const check = sure.length < all.length ? planBags(bags, products, all.map(row), variantBarcodeIndex) : plan;
    return {
      confirmed: sure,
      orders: all.map(o => { const lacks = (o.status === 'pending' ? check : plan).waiting.get(o.id) || []; return { ...o, lacks, step: stepOf(o, lacks) }; }),
    };
  }, [docs, bags, products, variantBarcodeIndex]);

  useEffect(() => {
    if (!banner) return;
    const timeout = setTimeout(() => setBanner(null), 10000);
    return () => clearTimeout(timeout);
  }, [banner]);

  const dismissBanner = useCallback(() => setBanner(null), []);
  const pendingCount = orders.filter(o => o.step === 'call').length;
  const value = { orders, confirmed, loading: isManager && !docs && !failed, failed, pendingCount, banner, dismissBanner, pulseKey };
  return <OrderNotificationsContext.Provider value={value}>{children}</OrderNotificationsContext.Provider>;
}

export function useOrderNotifications() {
  const ctx = useContext(OrderNotificationsContext);
  if (!ctx) throw new Error('useOrderNotifications must be used within OrderNotificationsProvider');
  return ctx;
}
