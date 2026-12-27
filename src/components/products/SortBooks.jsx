import { useState } from 'react';
import Sheet from '../caisse/Sheet';
import { childrenOf, productsIn } from '../../lib/categoryMoves';
import { guessShelf, SHELVES } from '../../lib/romans';

// The three shelves of stories, inside the same category ("Livres & Culture").
export function bookShelves(categories, products) {
  for (const main of childrenOf(null, categories)) {
    const kids = childrenOf(main.id, categories);
    const at = SHELVES.map(([key, name, test]) => ({ key, name, cat: kids.find(test) }));
    if (!at[0].cat) continue;
    const rows = at.flatMap(s => (s.cat ? productsIn(s.cat.id, categories, products).map(p => ({ p, now: s.key, to: guessShelf(p, s.key) })) : []));
    const todo = rows.filter(r => r.to !== r.now).length + at.filter(s => !s.cat || s.cat.name !== s.name).length;
    return { main, at, rows, todo };
  }
  return null;
}

// Nothing moves before "Ranger": the app proposes, the owner corrects.
export default function SortBooks({ shelves, addCategory, saveCategories, updateMany, run, busy, onClose }) {
  const { main, at, rows } = shelves;
  const [to, setTo] = useState({});
  const [first] = useState(() => [...rows].sort((a, b) => (b.to !== b.now) - (a.to !== a.now) || a.p.name.localeCompare(b.p.name, 'fr')).map(r => r.p.id));
  const place = r => to[r.p.id] || r.to;
  const list = first.map(id => rows.find(r => r.p.id === id)).filter(Boolean);
  const count = key => list.filter(r => place(r) === key).length;
  const moving = list.filter(r => place(r) !== r.now).length;

  async function save() {
    const ok = await run(async () => {
      const ids = {};
      for (const s of at) ids[s.key] = s.cat?.id || (count(s.key) ? await addCategory(s.name, main.id) : null);
      // Products first, all by id: a shelf that changes its name keeps them.
      const changes = list.map(r => {
        const same = place(r) === r.now;
        const path = [main.id, ids[place(r)], ...(same ? (r.p.categoryPath || []).slice(2) : [])];
        return path.join('/') === (r.p.categoryPath || []).join('/') ? null : { id: r.p.id, data: { categoryId: main.id, categoryPath: path, subcategory: path[1] } };
      }).filter(Boolean);
      if (changes.length) await updateMany(changes);
      const names = at.filter(s => s.cat && s.cat.name !== s.name).map(s => [s.cat.id, { name: s.name }]);
      if (names.length) await saveCategories(Object.fromEntries(names));
    }, 'Livres rangés');
    if (ok) onClose();
  }

  return (
    <Sheet wide title="Ranger les romans et histoires" onClose={busy ? () => {} : onClose}>
      <p className="text-[16px] font-bold text-[#52617A]">Une proposition : corrigez si un livre est au mauvais endroit. Rien ne bouge avant « Ranger ».</p>
      <ul className="grid grid-cols-3 gap-2">{at.map(s => <li key={s.key} className="rounded-xl bg-[#EAF0FA] p-3"><b className="block text-[22px] font-black leading-none">{count(s.key)}</b><span className="mt-1 block text-[14px] font-extrabold leading-tight">{s.name}</span></li>)}</ul>
      <ul>{list.map(r => (
        <li key={r.p.id} className="py-2.5 border-t border-[#E4EAF4] flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
          <span className="flex-1 min-w-0 text-[16px] font-extrabold leading-snug"><bdi>{r.p.name}</bdi></span>
          <select value={place(r)} onChange={e => setTo(t => ({ ...t, [r.p.id]: e.target.value }))} aria-label={`Rayon de ${r.p.name}`} className={`h-11 shrink-0 rounded-xl border-2 px-3 text-[16px] font-extrabold ${place(r) !== r.now ? 'border-[#FFC107] bg-[#FFF1C2]' : 'border-[#C9D5E8] bg-white'}`}>{at.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}</select>
        </li>
      ))}</ul>
      <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 pt-3 pb-5 bg-white border-t border-[#E4EAF4]"><button disabled={busy} onClick={save} className="press w-full min-h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-60">{busy ? 'Un instant...' : moving ? `Ranger ${moving} livre${moving > 1 ? 's' : ''}` : 'Ranger'}</button></div>
    </Sheet>
  );
}
