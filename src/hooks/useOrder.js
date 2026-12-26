import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import { useToast } from '../components/Toast';
import { WHY } from '../components/orders/ui';
import { linesOf } from '../lib/orders';
import { useMyOrders } from './useMyOrder';
import { useProducts } from './useProducts';

const NONE = [];

// One order: from the open ones, or read by itself once it is finished.
export function useOrder(id) {
  const { orders, loading } = useOrderNotifications();
  const { products } = useProducts();
  const open = orders.find(o => o.id === id);
  const alone = useMyOrders(useMemo(() => (id && !open && !loading ? [id] : NONE), [id, open, loading]));
  const old = alone.orders[0];
  // Just finished: the last thing seen stays on screen while it is read again.
  const [kept, setKept] = useState(null);
  useEffect(() => { if (open) setKept(open); }, [open]);
  const order = useMemo(() => open || (old && { ...old, lines: linesOf(old, products), lacks: NONE, step: 'done' }) || (kept?.id === id && alone.loading ? kept : null), [open, old, products, kept, id, alone.loading]);
  return { order, loading: !order && (loading || alone.loading) };
}

// Runs one change, and says what went wrong in words.
export function useRun() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, ok) => {
    if (!navigator.onLine) { toast(WHY.offline, 'error'); return false; }
    setBusy(true);
    try { const r = await fn(); if (ok) toast(ok); return r ?? true; } catch (err) {
      if (err.message !== 'nothing') { console.error(err); toast(WHY[err.message] || "Ce n'est pas enregistré. Réessayez.", 'error'); }
      return false;
    } finally { setBusy(false); }
  }, [toast]);
  return { busy, run };
}
