import { useMemo, useRef, useState } from 'react';
import { collection, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useProducts } from '../../hooks/useProducts';
import { MANUEL_CLASSES, MANUEL_MATIERES } from '../../lib/manuelLevels';
import { guessProduct, newProduct, seriesOf, similarNames, toNumber } from '../../lib/productSmart';
import { keyOf, seriesName } from '../../lib/series';
import { formatPrice } from '../../lib/pricing';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import { useToast } from '../Toast';

const small = 'h-12 w-full min-w-0 rounded-xl border border-[#C9D5E8] bg-white px-3 text-[17px] font-extrabold outline-none focus:border-[#0D47A1]';

// The same book for every class: names, classes and publisher are filled in,
// only the codes and prices are left.
// `start`: a series already there, to add the classes it misses.
export default function SeriesSheet({ start = {}, onClose, onDone }) {
  const { isAdmin } = useAuth();
  const { products, findCode, createProducts } = useProducts();
  const toast = useToast();
  const [base, setBase] = useState(start.title || '');
  const [level, setLevel] = useState(start.level || 'Primaire');
  const [subject, setSubject] = useState(start.subject || null);
  const [edition, setEdition] = useState(start.publisher || null);
  const [edits, setEdits] = useState({}); // grade → { name, code, price, quantity, off }
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  const guess = useMemo(() => guessProduct(base, products), [base, products]);
  const rows = useMemo(() => (base.trim().length > 2 ? seriesOf(base, level, products, start.books) : []).map(r => ({ code: '', price: '', quantity: '', ...r, ...(start.only && r.grade !== start.only && !r.exists && { off: true }), ...edits[r.grade] })), [base, level, products, edits, start]);
  const theSubject = subject ?? (guess?.subject || '');
  const theEdition = edition ?? (guess?.edition || '');
  const chosen = rows.filter(r => !r.exists && !r.off);
  const set = (grade, data) => setEdits(e => ({ ...e, [grade]: { ...e[grade], ...data } }));
  const codes = chosen.map(r => r.code.trim().toLowerCase()).filter(Boolean);
  const codeError = r => { const c = r.code.trim(); return c && (codes.filter(x => x === c.toLowerCase()).length > 1 ? 'Code écrit deux fois' : findCode(c) ? `Code de ${findCode(c).product.name}` : ''); };
  const bad = chosen.some(r => codeError(r) || !r.name.trim() || toNumber(r.price) > 99999);

  function onKeyDown(e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const fields = [...formRef.current.querySelectorAll('input[data-step]')];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) { next.focus(); next.select(); }
  }

  async function save(e) {
    e.preventDefault();
    if (busy || !chosen.length || bad) return;
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    const twins = chosen.flatMap(r => similarNames(r.name, products).filter(s => s.same).map(() => r.name));
    if (twins.length && !window.confirm(`Ces noms existent déjà :\n${twins.join('\n')}\n\nAjouter quand même ?`)) return;
    setBusy(true);
    try {
      await createProducts(chosen.map(r => {
        const quantity = r.quantity === '' ? null : parseInt(r.quantity, 10);
        return {
          id: doc(collection(db, 'products')).id, cost: isAdmin ? { basePriceCost: 0 } : null, counted: quantity !== null,
          data: { ...(start.key && keyOf(seriesName(r.name)) !== start.key && { series: start.name }), ...newProduct({ name: r.name, code: r.code, price: toNumber(r.price), quantity, manuel: true, level, grade: r.grade, subject: theSubject, edition: theEdition.trim(), brand: guess?.brand || '' }) },
        };
      }));
      toast(`${chosen.length} livre${chosen.length > 1 ? 's' : ''} ajouté${chosen.length > 1 ? 's' : ''}`);
      onDone();
    } catch (err) {
      console.error(err);
      toast("Les livres ne sont pas enregistrés. Réessayez.", 'error');
      setBusy(false);
    }
  }

  return (
    <Sheet title="Ajouter une série" onClose={onClose} wide>
      <form ref={formRef} onSubmit={save} onKeyDown={onKeyDown} className="flex flex-col gap-4">
        <label className={labelCls}>Nom, sans la classe<input autoFocus data-step dir="auto" value={base} onChange={e => { setBase(e.target.value); setEdits({}); }} placeholder="Super Maths" autoComplete="off" className={fieldCls} /></label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Niveau">{Object.keys(MANUEL_CLASSES).map(l => <button type="button" key={l} aria-pressed={level === l} onClick={() => { setLevel(l); setEdits({}); }} className={`press h-12 rounded-xl text-[16px] font-extrabold ${level === l ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA]'}`}>{l}</button>)}</div>
        {rows.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelCls}>Matière<select value={theSubject} onChange={e => setSubject(e.target.value)} className={fieldCls}><option value="">—</option>{[...new Set([...MANUEL_MATIERES, theSubject].filter(Boolean))].map(m => <option key={m}>{m}</option>)}</select></label>
              <label className={labelCls}>Éditeur<input value={theEdition} onChange={e => setEdition(e.target.value)} className={fieldCls} /></label>
            </div>
            <ul className="flex flex-col gap-2.5">
              {rows.map(r => (r.exists ? (
                <li key={r.grade} className="rounded-2xl bg-[#E3F1E7] px-4 py-3 flex items-center justify-between gap-3 text-[16px] font-extrabold"><bdi>{r.exists.name}</bdi><span className="text-[#1B6B3A] shrink-0">Existe déjà{r.exists.basePriceSell ? `, ${formatPrice(r.exists.basePriceSell)}` : ''}</span></li>
              ) : (
                <li key={r.grade} className={`rounded-2xl p-3 flex flex-col gap-2 ${r.off ? 'bg-white border border-dashed border-[#C9D5E8]' : 'bg-[#F3F6FB]'}`}>
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={!r.off} onChange={e => set(r.grade, { off: !e.target.checked })} aria-label={`Ajouter ${r.grade}`} className="w-6 h-6 shrink-0 accent-[#0D47A1]" />
                    {r.off ? <span className="min-h-12 flex items-center text-[16px] font-bold text-[#52617A]"><bdi>{r.name}</bdi></span> : <input dir="auto" value={r.name} onChange={e => set(r.grade, { name: e.target.value })} aria-label={`Nom ${r.grade}`} className={small} />}
                  </div>
                  {!r.off && (
                    <div className="grid grid-cols-[1fr_84px_72px] gap-2">
                      <input data-step value={r.code} onChange={e => set(r.grade, { code: e.target.value })} placeholder="Code" aria-label={`Code ${r.grade}`} autoComplete="off" className={small} />
                      <input data-step inputMode="decimal" value={r.price} onChange={e => set(r.grade, { price: e.target.value.replace(/[^\d.,]/g, '').slice(0, 9) })} placeholder="Prix" aria-label={`Prix ${r.grade}`} className={small} />
                      <input inputMode="numeric" value={r.quantity} onChange={e => set(r.grade, { quantity: e.target.value.replace(/\D/g, '').slice(0, 5) })} placeholder="Qté" aria-label={`Quantité ${r.grade}`} className={small} />
                    </div>
                  )}
                  {!r.off && codeError(r) && <p role="alert" className="text-[15px] font-extrabold text-[#B3261E]"><bdi>{codeError(r)}</bdi></p>}
                </li>
              )))}
            </ul>
            <button disabled={busy || !chosen.length || bad} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : chosen.length ? `Ajouter ${chosen.length} livre${chosen.length > 1 ? 's' : ''}` : 'Toute la série existe déjà'}</button>
          </>
        )}
      </form>
    </Sheet>
  );
}
