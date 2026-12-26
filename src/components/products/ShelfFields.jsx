import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCategories } from '../../hooks/useCategories';
import { MANUEL_CLASSES, MANUEL_MATIERES, MANUEL_NIVEAUX } from '../../lib/manuelLevels';
import { fieldCls, labelCls } from '../caisse/styles';

const chip = on => `press min-h-11 px-4 rounded-xl text-[16px] font-extrabold ${on ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#14213D]'}`;
// Where a product goes: "manuel" with its class, or a category of the shop.
export default function ShelfFields({ value, onChange, products = [], manuels = true }) {
  const { isAdmin } = useAuth();
  const { mainCategories, subCategoriesOf, addCategory } = useCategories();
  const [newSub, setNewSub] = useState(null);
  const set = data => onChange({ ...value, ...data });
  const editions = value.manuel ? [...new Set(products.map(p => p.manuelInfo?.edition).filter(Boolean))].sort() : [];
  const subs = value.categoryId ? subCategoriesOf(value.categoryId) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Catégorie">
        {manuels && <button type="button" aria-pressed={value.manuel} onClick={() => set({ manuel: true })} className={chip(value.manuel)}>Manuel scolaire</button>}
        {mainCategories.map(c => {
          const on = !value.manuel && (value.categoryId === c.id || value.categoryId === c.name);
          return <button type="button" key={c.id} aria-pressed={on} onClick={() => set({ manuel: false, categoryId: c.id, subcategoryId: '' })} className={chip(on)}>{c.name}</button>;
        })}
      </div>
      {!value.manuel && value.categoryId && (subs.length > 0 || isAdmin) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sous-catégorie">
          {subs.map(c => <button type="button" key={c.id} aria-pressed={value.subcategoryId === c.id} onClick={() => set({ subcategoryId: value.subcategoryId === c.id ? '' : c.id })} className={chip(value.subcategoryId === c.id)}>{c.name}</button>)}
          {isAdmin && (newSub === null
            ? <button type="button" onClick={() => setNewSub('')} className="press min-h-11 px-3 text-[15px] font-extrabold text-[#0D47A1] underline">+ Sous-catégorie</button>
            : <input autoFocus value={newSub} onChange={e => setNewSub(e.target.value)} onBlur={() => setNewSub(null)} placeholder="Nom, puis Entrée" aria-label="Nouvelle sous-catégorie" className="h-11 w-44 rounded-xl border border-[#C9D5E8] px-3 text-[16px] font-bold outline-none"
                onKeyDown={async e => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault(); e.stopPropagation();
                  if (newSub.trim()) set({ subcategoryId: await addCategory(newSub.trim(), value.categoryId) });
                  setNewSub(null);
                }} />)}
        </div>
      )}
      {value.manuel && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Niveau<select value={value.level} onChange={e => set({ level: e.target.value, grade: '' })} className={fieldCls}><option value="">—</option>{MANUEL_NIVEAUX.map(l => <option key={l}>{l}</option>)}</select></label>
          {MANUEL_CLASSES[value.level]
            ? <label className={labelCls}>Classe<select value={value.grade} onChange={e => set({ grade: e.target.value })} className={fieldCls}><option value="">—</option>{MANUEL_CLASSES[value.level].map(g => <option key={g}>{g}</option>)}</select></label>
            : <label className={labelCls}>Classe<input value={value.grade} disabled={!value.level} onChange={e => set({ grade: e.target.value })} className={fieldCls} /></label>}
          <label className={labelCls}>Matière<select value={value.subject} onChange={e => set({ subject: e.target.value })} className={fieldCls}><option value="">—</option>{[...new Set([...MANUEL_MATIERES, value.subject].filter(Boolean))].map(m => <option key={m}>{m}</option>)}</select></label>
          <label className={labelCls}>Éditeur<input list="editions" value={value.edition} onChange={e => set({ edition: e.target.value })} className={fieldCls} /></label>
          <datalist id="editions">{editions.map(e => <option key={e} value={e} />)}</datalist>
        </div>
      )}
    </div>
  );
}
