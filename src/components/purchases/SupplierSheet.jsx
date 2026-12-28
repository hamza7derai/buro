import { useState } from 'react';
import { X } from 'lucide-react';
import { useSuppliers } from '../../hooks/useSuppliers';
import { flat } from '../../lib/codes';
import { sameHouse } from '../../lib/series';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import { useToast } from '../Toast';
import Num from './Num';

// New supplier, or the details of one. `hints`: publishers met in his arrivals.
export default function SupplierSheet({ supplier, start = '', owns = [], hints = [], onClose, onSaved }) {
  const { suppliers, addSupplier, updateSupplier } = useSuppliers();
  const toast = useToast();
  const [v, setV] = useState({ name: supplier?.name || start, phone: supplier?.phone || '', email: supplier?.email || '', address: supplier?.address || '', notes: supplier?.notes || '', discount: supplier?.discount ?? null, owns: supplier?.owns || owns });
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const set = data => setV(x => ({ ...x, ...data }));
  const text = key => ({ value: v[key], onChange: e => set({ [key]: e.target.value }), autoComplete: 'off', className: fieldCls });
  const twin = v.name.trim() && suppliers.find(s => s.id !== supplier?.id && sameHouse(s.name, v.name));
  const plus = (list, w) => (w.trim() && !list.some(o => flat(o) === flat(w.trim())) ? [...list, w.trim()] : list);

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    if (!v.name.trim()) { toast('Écrivez le nom', 'error'); return; }
    setBusy(true);
    const data = { ...v, name: v.name.trim(), owns: plus(v.owns, word) };
    try {
      const id = supplier ? (await updateSupplier(supplier.id, data), supplier.id) : await addSupplier(data);
      onSaved?.({ id, ...data });
      onClose();
    } catch (err) { console.error(err); toast('Pas enregistré. Réessayez.', 'error'); setBusy(false); }
  }

  return (
    <Sheet title={supplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className={labelCls}>Nom<input autoFocus={!supplier} dir="auto" {...text('name')} />{twin && <span className="text-[#A33B00]">Ce fournisseur existe déjà : <bdi>{twin.name}</bdi></span>}</label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Téléphone<input inputMode="tel" {...text('phone')} /></label>
          <label className={labelCls}>Remise habituelle %<Num label="Remise habituelle %" value={v.discount} onChange={discount => set({ discount })} className="!h-[52px] !text-left !px-4 !text-[18px] !rounded-xl" /></label>
        </div>
        <div className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col gap-3">
          <div>
            <div className="text-[16px] font-extrabold">Ce que vous prenez chez lui</div>
            <div className="text-[15px] font-semibold text-[#52617A]">Des éditeurs, des marques ou des séries. L'application saura à qui les commander.</div>
          </div>
          {v.owns.length > 0 && <div className="flex flex-wrap gap-2">{v.owns.map(o => <button type="button" key={o} onClick={() => set({ owns: v.owns.filter(x => x !== o) })} aria-label={`Retirer ${o}`} className="press min-h-11 pl-4 pr-3 rounded-full bg-[#0D47A1] text-white text-[16px] font-extrabold flex items-center gap-1.5"><bdi>{o}</bdi><X size={18} /></button>)}</div>}
          <div className="flex gap-2">
            <input value={word} onChange={e => setWord(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); set({ owns: plus(v.owns, word) }); setWord(''); } }} placeholder="Ex. Esprit" aria-label="Édition, marque ou série" autoComplete="off" dir="auto" className={fieldCls} />
            <button type="button" onClick={() => { set({ owns: plus(v.owns, word) }); setWord(''); }} className="press shrink-0 px-4 rounded-xl bg-white border border-[#C9D5E8] text-[16px] font-extrabold">Ajouter</button>
          </div>
          {hints.filter(h => !v.owns.includes(h)).length > 0 && <div className="flex flex-wrap gap-2 items-center"><span className="text-[15px] font-bold text-[#52617A]">Vu dans ses bons :</span>{hints.filter(h => !v.owns.includes(h)).map(h => <button type="button" key={h} onClick={() => set({ owns: plus(v.owns, h) })} className="press min-h-11 px-3 rounded-full bg-[#DCE8FA] text-[#0D47A1] text-[15px] font-extrabold"><bdi>{h}</bdi></button>)}</div>}
        </div>
        <details open={!!(supplier?.email || supplier?.address || supplier?.notes)}>
          <summary className="min-h-11 flex items-center text-[16px] font-extrabold text-[#0D47A1] cursor-pointer">Adresse, email et notes</summary>
          <div className="flex flex-col gap-3 pt-2">
            <label className={labelCls}>Adresse<input {...text('address')} /></label>
            <label className={labelCls}>Email<input inputMode="email" {...text('email')} /></label>
            <label className={labelCls}>Notes<textarea {...text('notes')} rows={3} className={`${fieldCls} !h-auto py-3`} /></label>
          </div>
        </details>
        <button disabled={busy || !!twin} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : 'Enregistrer'}</button>
      </form>
    </Sheet>
  );
}
