import { useMemo, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { ArrowLeft, Camera } from 'lucide-react';
import { db } from '../../firebase';
import { useBagActions } from '../../hooks/useBags';
import { usePacks } from '../../hooks/usePacks';
import { useProducts } from '../../hooks/useProducts';
import { useSchools } from '../../hooks/useSchools';
import { flat } from '../../lib/codes';
import { readListFiles } from '../../lib/listFiles';
import { formatPrice } from '../../lib/pricing';
import { GRADES, gradeOrder, shortGrade } from '../../lib/schoolLists';
import { newLine, totalOf } from '../../lib/bags';
import { uploadPackImage } from '../../lib/uploadImage';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

function Choice({ label, value, options, onChange }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-[15px] font-bold text-[#52617A] mb-1">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map(([v, l]) => <button key={l} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`press min-h-[52px] px-2 rounded-xl text-[17px] font-extrabold ${value === v ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#14213D]'}`}>{l}</button>)}
      </div>
    </fieldset>
  );
}

export default function NewBag({ season, onClose, onCreated }) {
  const { schools, loading } = useSchools();
  const { packs } = usePacks();
  const { products } = useProducts();
  const { createBag } = useBagActions();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [school, setSchool] = useState(null); // school, or { other: true }
  const [pack, setPack] = useState(null);
  const [all, setAll] = useState(null); // lines of the list
  const [f, setF] = useState({ name: '', phone: '', notes: '', advance: '', gender: '', covering: null, supplies: true, schoolName: '', grade: '' });
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));

  const lists = useMemo(() => packs.filter(p => p.schoolId === school?.id && (!p.year || p.year.slice(0, 4) >= season.slice(0, 4))).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade)), [packs, school, season]);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const lines = (all || []).filter(l => f.supplies || l.book);
  const rare = lines.map(l => products.find(p => p.id === l.productId)).filter(p => p?.hardToFind);
  const digits = f.phone.replace(/\D/g, '');
  const problem = !f.name.trim() ? 'Écrivez le nom' : digits.length < 9 ? 'Écrivez le téléphone' : !f.gender ? 'Garçon ou fille ?' : f.covering === null ? 'Avec ou sans couverture ?' : school?.other && !f.schoolName.trim() ? "Écrivez le nom de l'école" : '';

  async function choosePack(p) {
    setPack(p);
    try {
      const s = await getDocs(query(collection(db, 'packs', p.id, 'packItems'), orderBy('order')));
      setAll(s.docs.map(d => {
        const i = d.data();
        const product = products.find(x => x.id === i.productId);
        return newLine(product, { quantity: i.quantity, listText: i.listText || '', name: i.name, category: i.category, ...(product ? {} : { unitPrice: i.unitPrice || 0 }) });
      }));
    } catch (err) { console.error(err); toast('La liste ne se charge pas. Vérifiez internet.', 'error'); setPack(null); }
  }

  async function takePhoto(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { setPhoto((await readListFiles([file])).pages[0].blob); } catch { toast('Cette photo ne se lit pas', 'error'); }
  }

  async function save() {
    if (problem || busy) return;
    if (!navigator.onLine) { toast('Pas d\'internet : utilisez le carnet papier, puis saisissez ici', 'error'); return; }
    setBusy('Enregistrement...');
    try {
      const listImage = photo ? await uploadPackImage(`liste-${Date.now()}`, new File([photo], 'liste.jpg', { type: 'image/jpeg' })) : pack?.listImage || '';
      const bag = await createBag({
        season, name: f.name.trim(), phone: f.phone.trim(), notes: f.notes.trim(), gender: f.gender, covering: f.covering, supplies: f.supplies,
        schoolId: school.id || null, schoolName: school.other ? f.schoolName.trim() : school.name, grade: school.other ? f.grade : pack.grade, packId: pack?.id || null,
        listImage, lines, advance: parseFloat(f.advance.replace(',', '.')) || 0,
      });
      onCreated(bag);
    } catch (err) {
      console.error(err);
      toast("La préparation n'a pas été enregistrée. Réessayez.", 'error');
      setBusy('');
    }
  }

  const back = <button onClick={() => { if (pack) { setPack(null); setAll(null); } else setSchool(null); }} className="press self-start h-11 pr-4 text-[16px] font-extrabold text-[#0D47A1] flex items-center gap-2"><ArrowLeft size={20} /> Retour</button>;

  if (!school) {
    const shown = schools.filter(s => words.every(w => flat(s.name).includes(w)));
    return (
      <Sheet title="Quelle école ?" onClose={onClose} wide>
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une école" aria-label="Chercher une école" className={fieldCls} />
        <div className="grid sm:grid-cols-2 gap-2 max-h-[52vh] overflow-y-auto">
          {loading && <p className="text-[16px] font-bold text-[#52617A]">Chargement...</p>}
          {shown.map(s => <button key={s.id} onClick={() => setSchool(s)} className="press min-h-14 px-4 py-2 rounded-xl bg-[#EAF0FA] text-[17px] font-extrabold text-left"><bdi>{s.name}</bdi></button>)}
          <button onClick={() => { setSchool({ other: true }); setF(x => ({ ...x, schoolName: q })); setAll([]); }} className="press min-h-14 px-4 py-2 rounded-xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] text-[17px] font-extrabold text-left">Autre école</button>
        </div>
      </Sheet>
    );
  }
  if (!school.other && !pack) {
    return (
      <Sheet title={school.name} onClose={onClose} wide>
        {back}
        {lists.length ? (
          <div className="grid grid-cols-3 gap-2">{lists.map(p => <button key={p.id} disabled={!products.length} onClick={() => choosePack(p)} className="press min-h-16 rounded-xl bg-[#0D47A1] text-white text-[20px] font-black disabled:opacity-50">{shortGrade(p.grade) || p.name}</button>)}</div>
        ) : <p className="text-[16px] font-bold text-[#52617A]">Pas de liste pour cette école en {season}. Ajoutez-la dans Listes, ou choisissez « Autre école ».</p>}
      </Sheet>
    );
  }

  return (
    <Sheet title={school.other ? 'Autre école' : `${shortGrade(pack.grade)} · ${school.name}`} onClose={busy ? () => {} : onClose} wide>
      {back}
      {school.other && (
        <>
          <div className="grid grid-cols-[2fr_1fr] gap-3">
            <label className={labelCls}>École<input value={f.schoolName} onChange={e => set('schoolName', e.target.value)} className={fieldCls} /></label>
            <label className={labelCls}>Classe<select value={f.grade} onChange={e => set('grade', e.target.value)} className={fieldCls}><option value="">?</option>{GRADES.map(g => <option key={g}>{g}</option>)}</select></label>
          </div>
          <label className="press min-h-14 rounded-2xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] text-[17px] font-extrabold flex items-center justify-center gap-2.5 cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]"><Camera size={22} /> {photo ? 'Photo prise, changer' : 'Photo de la liste'}<input type="file" accept="image/*,application/pdf" onChange={takePhoto} className="sr-only" /></label>
        </>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <label className={labelCls}>Nom<input autoFocus={!school.other} value={f.name} onChange={e => set('name', e.target.value)} className={fieldCls} /></label>
        <label className={labelCls}>Téléphone<input type="tel" inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} className={fieldCls} /></label>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Choice label="Enfant" value={f.gender} onChange={v => set('gender', v)} options={[['boy', 'Garçon'], ['girl', 'Fille']]} />
        <Choice label="Couverture" value={f.covering} onChange={v => set('covering', v)} options={[[true, 'Avec'], [false, 'Sans']]} />
        <Choice label="Fournitures" value={f.supplies} onChange={v => set('supplies', v)} options={[[true, 'Avec'], [false, 'Sans']]} />
      </div>
      <div className="grid sm:grid-cols-[1fr_2fr] gap-3">
        <label className={labelCls}>Avance (DH)<input inputMode="decimal" value={f.advance} onChange={e => set('advance', e.target.value.replace(/[^\d.,]/g, ''))} placeholder="100 ou plus" className={fieldCls} /></label>
        <label className={labelCls}>Note<input value={f.notes} onChange={e => set('notes', e.target.value)} className={fieldCls} /></label>
      </div>
      {rare.length > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Prévenez le parent, difficile à trouver : <bdi>{rare.map(p => p.name).join(', ')}</bdi></p>}
      {!all ? <p className="text-[16px] font-bold text-[#52617A]">Chargement de la liste...</p>
        : lines.length > 0 && <p className="flex justify-between text-[17px] font-extrabold"><span>{lines.length} articles</span><span className="tabular-nums">environ {formatPrice(totalOf({ lines }))}</span></p>}
      {problem && f.name && <p className="text-[16px] font-extrabold text-[#A33B00]">{problem}</p>}
      <button disabled={!!problem || !!busy || !all} onClick={save} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy || 'Enregistrer et donner un numéro'}</button>
    </Sheet>
  );
}
