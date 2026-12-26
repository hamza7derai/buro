import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, setDoc, Timestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { addDays, startOf } from '../lib/day';
import { dateOf, dayId, saleDay, sumUp } from '../lib/stats';

const read = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
const itemsOf = async id => (await getDocs(collection(db, 'sales', id, 'saleItems'))).docs.map(d => d.data());
const range = (name, from, to) => query(collection(db, name), where('createdAt', '>=', Timestamp.fromDate(from)), where('createdAt', '<=', Timestamp.fromDate(new Date(to.getTime() - 1))));

async function inGroups(list, n, fn) {
  for (let i = 0; i < list.length; i += n) await Promise.all(list.slice(i, i + n).map(fn));
}

// When each bag or order was made, to know who had to wait. Asked once each.
const born = new Map();
async function learn(moves) {
  const want = [...new Set(moves.filter(m => ['bag', 'order'].includes(m.type) && m.refId).map(m => `${m.type === 'bag' ? 'bags' : 'orders'}/${m.refId}`))].filter(k => !born.has(k));
  await inGroups(want, 40, async k => { const s = await getDoc(doc(db, ...k.split('/'))); born.set(k, s.exists() ? s.data().createdAt?.seconds * 1000 || null : null); });
}
const waitedSince = from => m => { const t = born.get(`${m.type === 'bag' ? 'bags' : 'orders'}/${m.refId}`); return !!t && t < from.getTime(); };

async function makeDay(date, sales) {
  const moves = read(await getDocs(range('stockMovements', date, addDays(date, 1))));
  const items = {};
  await inGroups(sales, 40, async s => { items[s.id] = await itemsOf(s.id); });
  await learn(moves);
  return sumUp(sales, items, moves, waitedSince(date));
}

// Every day since the first sale (three years at most). The finished ones are read
// from their summary; a missing summary is made from the sales and saved.
export function useStats() {
  const [state, setState] = useState({ days: null, first: null, left: 0, failed: false });
  const [today] = useState(() => startOf(new Date()));
  const [live, setLive] = useState(null);

  useEffect(() => {
    let on = true;
    (async () => {
      const [oldest] = read(await getDocs(query(collection(db, 'sales'), orderBy('createdAt'), limit(1))));
      const start = oldest?.createdAt?.seconds ? startOf(new Date(oldest.createdAt.seconds * 1000)) : today;
      const first = new Date(Math.max(start, addDays(today, -1096)));
      const saved = await getDocs(collection(db, 'dayStats')).then(s => Object.fromEntries(s.docs.map(d => [d.id, d.data()])), err => { console.error(err); return {}; });
      const days = {};
      const missing = [];
      for (let d = first; d < today; d = addDays(d, 1)) { const id = dayId(d); if (saved[id]) days[id] = saved[id]; else missing.push(d); }
      if (!on) return;
      setState({ days: { ...days }, first, left: missing.length, failed: false });
      // Month by month, the newest first: what is looked at most comes first.
      missing.reverse();
      while (missing.length && on) {
        const some = missing.splice(0, 31);
        const from = some.at(-1); const to = addDays(some[0], 1);
        const byDay = new Map();
        read(await getDocs(range('sales', from, to))).forEach(s => byDay.set(saleDay(s), [...(byDay.get(saleDay(s)) || []), s]));
        for (const d of some) {
          if (!on) return;
          const id = dayId(d);
          days[id] = await makeDay(d, byDay.get(id) || []);
          setDoc(doc(db, 'dayStats', id), days[id]).catch(err => console.error(err)); // made again next time
        }
        if (on) setState({ days: { ...days }, first, left: missing.length, failed: false });
      }
    })().catch(err => { console.error(err); if (on) setState(s => ({ ...s, days: s.days || {}, first: s.first || today, failed: true })); });
    return () => { on = false; };
  }, [today]);

  // Today is followed: only the articles of new sales are read.
  useEffect(() => {
    const items = {};
    let sales = []; let moves = []; let on = true; let turn = 0;
    const work = async () => {
      const mine = ++turn;
      await inGroups(sales.filter(s => !items[s.id]), 40, async s => { items[s.id] = await itemsOf(s.id); });
      await learn(moves);
      if (on && mine === turn) setLive(sumUp(sales, items, moves, waitedSince(today)));
    };
    const go = () => work().catch(err => { console.error(err); if (on) setState(s => ({ ...s, failed: true })); });
    const follow = (name, set) => onSnapshot(query(collection(db, name), where('createdAt', '>=', Timestamp.fromDate(today))), s => { set(read(s)); go(); }, err => { console.error(err); setState(x => ({ ...x, failed: true })); });
    const stops = [follow('sales', v => { sales = v; }), follow('stockMovements', v => { moves = v; })];
    return () => { on = false; stops.forEach(f => f()); };
  }, [today]);

  const days = useMemo(() => (state.days ? { ...state.days, ...(live && { [dayId(today)]: live }) } : null), [state.days, live, today]);
  return { ...state, days, ready: !!days && !!live, loading: !days && !state.failed, from: state.first && dateOf(dayId(state.first)) };
}
