import { useMemo, useRef, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../../firebase';
import { useBagActions } from '../../hooks/useBags';
import { usePacks } from '../../hooks/usePacks';
import { useProducts } from '../../hooks/useProducts';
import { useSchools } from '../../hooks/useSchools';
import { flat } from '../../lib/codes';
import { gradeOrder, shortGrade } from '../../lib/schoolLists';
import { bagCode, bagId, newLine } from '../../lib/bags';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

const chip = on => `press min-h-[52px] px-4 rounded-xl text-[17px] font-extrabold ${on ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#14213D]'}`;

// Starts a bag from its paper ticket: the number, then the school and class.
// Everything else is on the paper and can be added later.
export default function NewBag({ season, bags, onClose, onOpen }) {
  const { schools } = useSchools();
  const { packs } = usePacks();
  const { products } = useProducts();
  const { createBag } = useBagActions();
  const toast = useToast();
  const [number, setNumber] = useState('');
  const [q, setQ] = useState('');
  const [school, setSchool] = useState(null);
  const [pack, setPack] = useState(null);
  const [supplies, setSupplies] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const numberRef = useRef(null);

  const n = parseInt(number, 10) || 0;
  const known = bags.find(b => b.number === n);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const found = schools.filter(s => words.every(w => flat(s.name).includes(w)));
  const lists = useMemo(() => packs.filter(p => p.schoolId === school?.id && (!p.year || p.year.slice(0, 4) >= season.slice(0, 4))).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade)), [packs, school, season]);

  async function linesOf(p) {
    const s = await getDocs(query(collection(db, 'packs', p.id, 'packItems'), orderBy('order')));
    return s.docs.map(d => {
      const i = d.data();
      const product = products.find(x => x.id === i.productId);
      return newLine(product, { quantity: i.quantity, listText: i.listText || '', name: i.name, category: i.category, ...(product ? {} : { unitPrice: i.unitPrice || 0 }) });
    }).filter(l => supplies || l.book);
  }

  // `next`: stays here for the following ticket of the pile.
  async function save({ free = false, next = false } = {}) {
    if (busy) return;
    if (!n) { toast('Tapez le numéro du ticket', 'error'); numberRef.current?.focus(); return; }
    if (!navigator.onLine) { toast("Il faut internet. Continuez sur papier, vous le saisirez après.", 'error'); return; }
    setBusy(true);
    try {
      const bag = await createBag({
        season, number: n, free, supplies, lines: free ? [] : await linesOf(pack),
        schoolId: school?.id || null, schoolName: school?.name || q.trim(), grade: free ? '' : pack.grade, packId: free ? null : pack.id, listImage: free ? '' : pack.listImage || '',
        name: '', phone: '', notes: '',
      });
      if (!next) { onOpen(bag.id); return; }
      setSaved(`${bagCode(n)} enregistré`);
      setNumber('');
      numberRef.current?.focus();
    } catch (err) {
      console.error(err);
      toast(err.message === 'used' ? `Le numéro ${bagCode(n)} est déjà utilisé` : "Ce n'est pas enregistré. Réessayez.", 'error');
    }
    setBusy(false);
  }

  return (
    <Sheet title="Préparer un sac" onClose={onClose} wide>
      <form onSubmit={e => { e.preventDefault(); if (known) onOpen(bagId(season, n)); else document.getElementById('bag-school')?.focus(); }}>
        <label className={labelCls}>Numéro du ticket
          <input ref={numberRef} autoFocus inputMode="numeric" value={number} onChange={e => { setNumber(e.target.value.replace(/\D/g, '').slice(0, 4)); setSaved(''); }} placeholder="0001" className="h-[72px] w-full rounded-xl border-2 border-[#0D47A1] px-5 text-[38px] font-black tabular-nums text-[#14213D] placeholder:text-[#C9D5E8] outline-none" />
        </label>
      </form>
      {saved && <p role="status" className="text-[16px] font-extrabold text-[#1B6B3A]">{saved}</p>}
      {known ? (
        <button onClick={() => onOpen(known.id)} className="press min-h-16 rounded-2xl bg-[#FFC107] px-4 text-[18px] font-black">Ouvrir le sac {bagCode(n)}{(known.name || known.schoolName) && <> · <bdi>{known.name || known.schoolName}</bdi></>}</button>
      ) : (
        <>
          {school ? (
            <div className="flex items-center gap-3"><span className="flex-1 min-w-0 text-[19px] font-black"><bdi>{school.name}</bdi></span><button onClick={() => { setSchool(null); setPack(null); setQ(''); }} className="press h-11 px-3 text-[16px] font-extrabold text-[#0D47A1] underline">Changer</button></div>
          ) : (
            <>
              <label className={labelCls}>École<input id="bag-school" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && found.length === 1) setSchool(found[0]); }} placeholder="Chercher" autoComplete="off" className={fieldCls} /></label>
              <div className="flex flex-wrap gap-2 max-h-[30vh] overflow-y-auto">{found.map(s => <button key={s.id} onClick={() => setSchool(s)} className={chip(false)}><bdi>{s.name}</bdi></button>)}</div>
            </>
          )}
          {school && (lists.length ? <div className="flex flex-wrap gap-2" role="group" aria-label="Niveau">{lists.map(p => <button key={p.id} aria-pressed={pack?.id === p.id} onClick={() => setPack(p)} className={`${chip(pack?.id === p.id)} min-w-[80px]`}>{shortGrade(p.grade) || p.name}</button>)}</div>
            : <p className="text-[16px] font-bold text-[#52617A]">Pas encore de liste pour cette école en {season}.</p>)}
          {pack && (
            <>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Fournitures">{[[true, 'Avec fournitures'], [false, 'Sans fournitures']].map(([v, l]) => <button key={l} aria-pressed={supplies === v} onClick={() => setSupplies(v)} className={chip(supplies === v)}>{l}</button>)}</div>
              <button disabled={busy || !products.length} onClick={() => save()} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : 'Commencer à scanner'}</button>
              <button disabled={busy || !products.length} onClick={() => save({ next: true })} className="press h-14 shrink-0 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold disabled:opacity-50">Enregistrer, ticket suivant</button>
            </>
          )}
          {!pack && <button disabled={busy} onClick={() => save({ free: true })} className="press min-h-14 rounded-2xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] px-4 text-[16px] font-extrabold disabled:opacity-50">Nouvelle école : scanner sans liste</button>}
        </>
      )}
    </Sheet>
  );
}
