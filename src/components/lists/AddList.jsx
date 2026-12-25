import { useEffect, useState } from 'react';
import { collection, doc } from 'firebase/firestore';
import { FileUp, X } from 'lucide-react';
import { db } from '../../firebase';
import { usePacks } from '../../hooks/usePacks';
import { useProducts } from '../../hooks/useProducts';
import { useSchools } from '../../hooks/useSchools';
import { flat } from '../../lib/codes';
import { readListFiles } from '../../lib/listFiles';
import { GRADES, currentSchoolYear, levelOf, mergeLines, packNames, packTotals, shortGrade } from '../../lib/schoolLists';
import { uploadPackImage } from '../../lib/uploadImage';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

export default function AddList({ school, packs, onClose, onDone }) {
  const { schools, addSchool } = useSchools();
  const { products } = useProducts();
  const { createPack, updatePack, savePackItems } = usePacks();
  const toast = useToast();
  const [name, setName] = useState(school?.name || '');
  const [year, setYear] = useState(currentSchoolYear);
  const [pages, setPages] = useState([]); // { url, blob, grade, lines }
  const [busy, setBusy] = useState('');

  useEffect(() => () => pages.forEach(p => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(e) {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy('Lecture du fichier...');
    try {
      const read = await readListFiles(files);
      if (read.school && !name) setName(read.school);
      if (read.year) setYear(read.year);
      setPages(p => [...p, ...read.pages.map(x => ({ ...x, url: URL.createObjectURL(x.blob) }))]);
    } catch (err) {
      console.error(err);
      toast(err.message === 'format' ? 'Choisissez un PDF ou une photo' : 'Ce fichier ne se lit pas', 'error');
    } finally { setBusy(''); }
  }

  const grades = pages.map(p => p.grade);
  const twice = grades.find((g, i) => g && grades.indexOf(g) !== i);
  const problem = !name.trim() ? "Écrivez le nom de l'école"
    : !pages.length ? 'Choisissez le fichier de la liste'
      : grades.some(g => !g) ? 'Choisissez la classe de chaque page'
        : twice ? `Deux pages ont la classe ${shortGrade(twice)}` : '';

  async function save() {
    if (problem || busy) return;
    if (!navigator.onLine) { toast('Il faut internet pour ajouter une liste', 'error'); return; }
    if (pages.some(p => p.lines.length) && !products.length) { toast('Les produits se chargent encore, réessayez', 'error'); return; }
    try {
      const known = school || schools.find(s => flat(s.name).trim() === flat(name).trim());
      const schoolId = known?.id || await addSchool(name.trim());
      const schoolName = known?.name || name.trim();
      for (const [n, page] of pages.entries()) {
        setBusy(`Envoi ${n + 1} sur ${pages.length}...`);
        // Same school, class and year: the page goes on the pack that exists.
        const pack = packs.find(p => p.schoolId === schoolId && p.grade === page.grade && (!p.year || p.year.replace(/\s/g, '').replace('/', '-') === year));
        const id = pack?.id || doc(collection(db, 'packs')).id;
        const listImage = await uploadPackImage(id, new File([page.blob], `liste-${year}.jpg`, { type: 'image/jpeg' }));
        if (pack) {
          await updatePack(id, { listImage, year, ...(page.lines.length ? { listLines: page.lines } : {}) });
        } else {
          const items = page.lines.length ? mergeLines([], page.lines, products) : [];
          await createPack(id, {
            ...packNames(page.grade, schoolName, id),
            description: '', mainImage: packs.find(p => p.schoolId === schoolId && p.mainImage)?.mainImage || '', badge: null,
            level: levelOf(page.grade), grade: page.grade, schoolId, schoolName, year,
            discountType: 'percent', discountValue: 0, upsellProductIds: [],
            ...packTotals(items), listImage, status: 'draft',
          });
          if (items.length) await savePackItems(id, items);
        }
      }
      toast(`${pages.length} liste${pages.length > 1 ? 's' : ''} ajoutée${pages.length > 1 ? 's' : ''}`);
      onDone(schoolId);
    } catch (err) {
      console.error(err);
      toast("L'envoi s'est arrêté. Réessayez, les pages déjà envoyées seront reprises.", 'error');
      setBusy('');
    }
  }

  return (
    <Sheet title="Ajouter une liste" onClose={busy ? () => {} : onClose} wide>
      <div className="grid grid-cols-[2fr_1fr] gap-3">
        <label className={labelCls}>École<input list="schools" readOnly={!!school} value={name} onChange={e => setName(e.target.value)} placeholder="Nom de l'école" className={fieldCls} /></label>
        <label className={labelCls}>Année<input value={year} onChange={e => setYear(e.target.value.trim())} className={fieldCls} /></label>
        <datalist id="schools">{schools.map(s => <option key={s.id} value={s.name} />)}</datalist>
      </div>
      <label className="press min-h-14 rounded-2xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] text-[17px] font-extrabold flex items-center justify-center gap-2.5 cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]">
        <FileUp size={22} /> {pages.length ? 'Ajouter un autre fichier' : 'Choisir le PDF ou une photo'}
        <input type="file" multiple accept="application/pdf,image/*,.json,application/json" onChange={pick} className="sr-only" />
      </label>
      {pages.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[44vh] overflow-y-auto">
          {pages.map((p, i) => (
            <li key={p.url} className="relative bg-[#F3F6FB] rounded-2xl p-2 flex flex-col gap-2">
              <img src={p.url} alt={`Page ${i + 1}`} className="w-full h-40 object-cover object-top rounded-xl bg-white" />
              <select value={p.grade} onChange={e => setPages(l => l.map((x, n) => (n === i ? { ...x, grade: e.target.value } : x)))} aria-label={`Classe de la page ${i + 1}`} className={`h-11 rounded-xl px-2 text-[16px] font-extrabold bg-white border ${p.grade ? 'border-[#C9D5E8]' : 'border-[#A33B00]'}`}>
                <option value="">Classe ?</option>
                {GRADES.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
              <button onClick={() => setPages(l => l.filter((_, n) => n !== i))} aria-label={`Enlever la page ${i + 1}`} className="press absolute top-3 right-3 w-11 h-11 rounded-xl bg-white text-[#B3261E] grid place-items-center shadow"><X size={20} /></button>
            </li>
          ))}
        </ul>
      )}
      {pages.length > 0 && problem && <p role="alert" className="text-[16px] font-extrabold text-[#A33B00]">{problem}</p>}
      <button disabled={!!problem || !!busy} onClick={save} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy || 'Ajouter'}</button>
    </Sheet>
  );
}
