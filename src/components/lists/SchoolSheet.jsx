import { useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ImagePlus } from 'lucide-react';
import { db } from '../../firebase';
import { packNames, packTotals } from '../../lib/schoolLists';
import { shrinkImage } from '../../lib/shrinkImage';
import { uploadPackImage } from '../../lib/uploadImage';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

const rateOf = p => (p.discountType && p.discountType !== 'percent' ? null : Number(p.discountValue) || 0);

// What all the lists of a school share: its name, its photo, a discount.
export default function SchoolSheet({ school, onClose }) {
  const toast = useToast();
  const rates = new Set(school.lists.map(rateOf));
  const same = rates.size === 1 && !rates.has(null) ? [...rates][0] : null; // null: not the same everywhere
  const [name, setName] = useState(school.name);
  const [photo, setPhoto] = useState(school.photo || '');
  const [rate, setRate] = useState(same ? String(same) : '');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState('');
  const value = Number(rate.replace(',', '.')) || 0;

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!navigator.onLine) { toast('Il faut internet pour ajouter une photo', 'error'); return; }
    setBusy('Envoi de la photo...');
    try { setPhoto(await uploadPackImage(`ecole-${school.id}`, await shrinkImage(file, 800, true))); } catch (err) { console.error(err); toast("La photo n'est pas partie. Réessayez.", 'error'); } finally { setBusy(''); }
  }

  async function save() {
    const title = name.trim();
    if (!title) { toast("Écrivez le nom de l'école", 'error'); return; }
    if (value > 90) { toast('La remise est trop grande', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy('Un instant...');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'schools', school.id), { name: title, photo }, { merge: true });
      school.lists.forEach(p => {
        const off = touched ? { discountType: 'percent', discountValue: value } : {};
        const price = touched ? { packPrice: packTotals([{ quantity: 1, unitPrice: p.totalItemsPrice || 0 }], off).packPrice } : {};
        batch.set(doc(db, 'packs', p.id), {
          schoolName: title, ...(photo !== (school.photo || '') && { mainImage: photo }), ...off, ...price, updatedAt: serverTimestamp(),
          ...(title !== school.name && p.grade && { name: packNames(p.grade, title, p.id).name }), // the address of the list doesn't change
        }, { merge: true });
      });
      await batch.commit();
      toast('École enregistrée');
      onClose();
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(''); }
  }

  return (
    <Sheet title="École" onClose={busy ? () => {} : onClose}>
      <div className="flex items-center gap-4">
        {photo ? <img src={photo} alt="" className="w-28 h-28 shrink-0 rounded-2xl object-contain bg-white border border-[#E4EAF4]" /> : <span className="w-28 h-28 shrink-0 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><ImagePlus size={34} /></span>}
        <div className="flex flex-col items-start gap-1">
          <label className="press min-h-12 px-4 rounded-xl bg-[#EAF0FA] text-[#0D47A1] text-[16px] font-extrabold flex items-center cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]">{photo ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" accept="image/*" disabled={!!busy} onChange={pick} className="sr-only" /></label>
          {photo && <button disabled={!!busy} onClick={() => setPhoto('')} className="press min-h-11 px-1 text-[15px] font-extrabold text-[#B3261E]">Enlever</button>}
        </div>
      </div>
      <label className={labelCls}>Nom de l'école<input dir="auto" value={name} onChange={e => setName(e.target.value)} className={fieldCls} /></label>
      {school.lists.length > 0 && (
        <label className={labelCls}>Remise sur toutes ses listes (%)
          <input inputMode="decimal" value={rate} placeholder={same === null ? 'Pas la même partout' : '0'} onChange={e => { setRate(e.target.value.replace(/[^\d.,]/g, '')); setTouched(true); }} className={fieldCls} />
          {touched && same === null && <span className="text-[15px] font-extrabold text-[#A33B00]">Remplace la remise de chaque liste.</span>}
        </label>
      )}
      <button disabled={!!busy} onClick={save} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-60">{busy || 'Enregistrer'}</button>
    </Sheet>
  );
}
