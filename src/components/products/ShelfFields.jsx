import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCategories } from '../../hooks/useCategories';
import { MANUEL_CLASSES, MANUEL_MATIERES, MANUEL_NIVEAUX } from '../../lib/manuelLevels';
import { allPublishers, knownPublisher, likePublisher } from '../../lib/series';
import { fieldCls, labelCls } from '../caisse/styles';

const chip = on => `press min-h-11 px-4 rounded-xl text-[16px] font-extrabold ${on ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#14213D]'}`;
function NewName({ value, onChange, label, onAdd }) {
  if (value === null) return <button type="button" onClick={() => onChange('')} className="press min-h-11 px-3 text-[15px] font-extrabold text-[#0D47A1] underline">+ {label}</button>;
  return <input autoFocus value={value} onChange={e => onChange(e.target.value)} onBlur={() => onChange(null)} placeholder="Nom / الاسم" aria-label={`${label}, nouveau nom`} className="h-11 w-48 rounded-xl border border-[#C9D5E8] px-3 text-[16px] font-bold outline-none"
    onKeyDown={async e => {
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      const [name, ar = ''] = value.split('/').map(x => x.trim()); // "Romans / روايات"
      if (name) await onAdd(name, ar);
      onChange(null);
    }} />;
}

// Where a product goes: "manuel" with its class, or a category of the shop.
export default function ShelfFields({ value, onChange, products = [], manuels = true }) {
  const { isAdmin } = useAuth();
  const { mainCategories, subCategoriesOf, addCategory } = useCategories();
  const [newSub, setNewSub] = useState(null);
  const [newType, setNewType] = useState(null);
  const [newMain, setNewMain] = useState(null);
  const set = data => onChange({ ...value, ...data });
  const editions = value.manuel ? [...new Set(products.map(p => p.manuelInfo?.edition).filter(Boolean))].sort() : [];
  const twin = value.manuel && !editions.includes(value.edition) ? likePublisher(value.edition, allPublishers(products, [])) : '';
  const subs = value.categoryId ? subCategoriesOf(value.categoryId) : [];
  const types = value.subcategoryId ? subCategoriesOf(value.subcategoryId) : [];

  return (
    <div className="flex flex-col gap-3">
      {manuels && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type">
          <button type="button" aria-pressed={!value.manuel} onClick={() => set({ manuel: false })} className={chip(!value.manuel)}>Produit</button>
          <button type="button" aria-pressed={value.manuel} onClick={() => set({ manuel: true })} className={chip(value.manuel)}>Manuel scolaire</button>
        </div>
      )}
      {!value.manuel && <div className="flex flex-wrap gap-2" role="group" aria-label="Catégorie">
        {mainCategories.map(c => {
          const on = !value.manuel && (value.categoryId === c.id || value.categoryId === c.name);
          return <button type="button" key={c.id} aria-pressed={on} onClick={() => set({ manuel: false, categoryId: c.id, subcategoryId: '', typeId: '' })} className={chip(on)}>{c.name}</button>;
        })}
        {isAdmin && manuels && <NewName value={newMain} onChange={setNewMain} label="Catégorie" onAdd={async (name, ar) => set({ categoryId: await addCategory(name, null, ar), subcategoryId: '', typeId: '' })} />}
      </div>}
      {!value.manuel && value.categoryId && (subs.length > 0 || isAdmin) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sous-catégorie">
          {subs.map(c => <button type="button" key={c.id} aria-pressed={value.subcategoryId === c.id} onClick={() => set({ subcategoryId: value.subcategoryId === c.id ? '' : c.id, typeId: '' })} className={chip(value.subcategoryId === c.id)}>{c.name}</button>)}
          {isAdmin && <NewName value={newSub} onChange={setNewSub} label="Sous-catégorie" onAdd={async (name, ar) => set({ subcategoryId: await addCategory(name, value.categoryId, ar), typeId: '' })} />}
        </div>
      )}
      {!value.manuel && value.subcategoryId && (types.length > 0 || isAdmin) && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Troisième niveau">
          {types.map(c => <button type="button" key={c.id} aria-pressed={value.typeId === c.id} onClick={() => set({ typeId: value.typeId === c.id ? '' : c.id })} className={chip(value.typeId === c.id)}>{c.name}</button>)}
          {isAdmin && <NewName value={newType} onChange={setNewType} label="Type" onAdd={async (name, ar) => set({ typeId: await addCategory(name, value.subcategoryId, ar) })} />}
        </div>
      )}
      {value.manuel && (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Niveau<select value={value.level} onChange={e => set({ level: e.target.value, grade: '' })} className={fieldCls}><option value="">—</option>{MANUEL_NIVEAUX.map(l => <option key={l}>{l}</option>)}</select></label>
          {MANUEL_CLASSES[value.level]
            ? <label className={labelCls}>Classe<select value={value.grade} onChange={e => set({ grade: e.target.value })} className={fieldCls}><option value="">—</option>{MANUEL_CLASSES[value.level].map(g => <option key={g}>{g}</option>)}</select></label>
            : <label className={labelCls}>Classe<input value={value.grade} disabled={!value.level} onChange={e => set({ grade: e.target.value })} className={fieldCls} /></label>}
          <label className={labelCls}>Matière<select value={value.subject} onChange={e => set({ subject: e.target.value })} className={fieldCls}><option value="">—</option>{[...new Set([...MANUEL_MATIERES, value.subject].filter(Boolean))].map(m => <option key={m}>{m}</option>)}</select></label>
          <label className={labelCls}>Éditeur<input list="editions" value={value.edition} onChange={e => set({ edition: e.target.value })} onBlur={() => { const known = knownPublisher(value.edition || '', allPublishers(products, [])); if (known !== value.edition) set({ edition: known }); }} className={fieldCls} /></label>
          <datalist id="editions">{editions.map(e => <option key={e} value={e} />)}</datalist>
          {twin && <button type="button" onClick={() => set({ edition: twin })} className="press col-span-2 min-h-11 px-4 py-2 rounded-xl bg-[#FFF1C2] text-left text-[16px] font-extrabold">Vous avez déjà « <bdi>{twin}</bdi> ». L'utiliser</button>}
        </div>
      )}
    </div>
  );
}
