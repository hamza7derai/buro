import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { HOURS } from '../lib/hours';

export function useHours() {
  const [state, setState] = useState({ hours: HOURS, loading: true, failed: false });
  useEffect(() => onSnapshot(doc(db, 'settings', 'hours'), s => setState({ hours: { ...HOURS, ...(s.exists() ? s.data() : {}) }, loading: false, failed: false }), err => { console.warn('hours', err.code); setState({ hours: HOURS, loading: false, failed: true }); }), []);
  return state;
}

// The time, once a minute: "Ouvert" becomes "Fermé" by itself.
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  return now;
}
