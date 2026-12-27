import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { ArrowLeft, Check, Lock, LockOpen, Plus, Printer, Trash2 } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { usePacks } from '../hooks/usePacks';
import { useProducts } from '../hooks/useProducts';
import Thumb from '../components/Thumb';
import { useToast } from '../components/Toast';
import PickProduct from '../components/lists/PickProduct';
import { printList } from '../components/lists/printList';
import { formatPrice } from '../lib/pricing';
import { discountOf, isLocked, itemOf, mergeLines, packTotals, shortGrade, withPrices } from '../lib/schoolLists';
import Loading from '../components/Loading';

const noProduct = i => !i.productId && !i.unitPrice; // an old typed line with a price is fine
const ready = i => !noProduct(i) && !i.check;

function Line({ item, locked, canEdit, onChange, onPick, onRemove }) {
  const missing = noProduct(item);
  return (
    <li className={`bg-white rounded-2xl p-3 flex items-center gap-3 ${missing || item.check ? 'ring-2 ring-[#FFC107]' : ''}`}>
      <Thumb src={item.image} className="w-12 h-12 shrink-0" />
      <button disabled={!canEdit} onClick={onPick} className="flex-1 min-w-0 min-h-11 text-left">
        {item.listText && <span className="block text-[14px] font-bold text-[#52617A] leading-snug"><bdi>{item.listText}</bdi></span>}
        <span className={`block text-[16px] font-extrabold leading-snug ${missing ? 'text-[#A33B00]' : ''}`}><bdi>{missing ? 'Choisir le produit' : [item.name, item.variantLabel].filter(Boolean).join(' ')}</bdi></span>
        {!missing && <span className="block text-[14px] font-bold text-[#52617A] tabular-nums">{item.unitPrice ? formatPrice(item.unitPrice) : <span className="font-extrabold text-[#A33B00]">Sans prix</span>}{item.added && ' · absent du pack avant'}</span>}
      </button>
      {canEdit && item.check && !missing && <button onClick={() => onChange({ check: false })} aria-label={`${item.name} est correct`} className="press w-11 h-11 shrink-0 rounded-xl bg-[#FFC107] grid place-items-center"><Check size={22} /></button>}
      {canEdit ? (
        <>
          <button onClick={() => onChange({ lock: !locked })} aria-pressed={locked} aria-label={locked ? `${item.listText || item.name} : obligatoire` : `${item.listText || item.name} : au choix du parent`} title={locked ? 'Obligatoire sur le site' : 'Le parent peut le décocher'} className={`press w-11 h-11 shrink-0 rounded-xl grid place-items-center ${locked ? 'bg-[#14213D] text-white' : 'bg-[#EAF0FA] text-[#0D47A1]'}`}>{locked ? <Lock size={19} /> : <LockOpen size={19} />}</button>
          <input inputMode="numeric" value={item.quantity} aria-label={`Quantité de ${item.listText || item.name}`} onFocus={e => e.target.select()} onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); onChange({ quantity: v > 0 ? Math.min(v, 999) : '' }); }} className="w-14 h-11 shrink-0 rounded-xl border border-[#C9D5E8] text-center text-[18px] font-extrabold tabular-nums outline-none focus:border-[#0D47A1]" />
          <button onClick={onRemove} aria-label={`Supprimer ${item.listText || item.name}`} className="press w-9 h-11 shrink-0 grid place-items-center text-[#52617A]"><Trash2 size={19} /></button>
        </>
      ) : <span className="text-[18px] font-black tabular-nums shrink-0">× {item.quantity}</span>}
    </li>
  );
}

export default function SchoolList() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { packs, loading, updatePack, savePackItems, deletePack } = usePacks();
  const { products, variantBarcodeIndex, loading: loadingProducts } = useProducts();
  const toast = useToast();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(null); // items as stored
  const [edited, setEdited] = useState(null);
  const [picking, setPicking] = useState(null); // index, or 'new'
  const [rate, setRate] = useState(null); // discount typed, in %
  const [saving, setSaving] = useState(false);
  const [big, setBig] = useState(false);
  const pack = packs.find(p => p.id === id);

  useEffect(() => {
    let on = true;
    getDocs(query(collection(db, 'packs', id, 'packItems'), orderBy('order')))
      .then(s => on && setSaved(s.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(err => { console.error(err); if (on) toast('La liste ne se charge pas', 'error'); });
    return () => { on = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lines read from the paper are proposed next to what the pack holds.
  const start = useMemo(() => {
    if (!saved || !pack || loadingProducts) return null;
    const merged = pack.listLines?.length ? mergeLines(saved, pack.listLines, products) : saved;
    return withPrices(merged, products).map(i => (noProduct(i) ? { ...i, listText: i.listText || i.name } : i));
  }, [saved, pack, loadingProducts, products]);

  if (loading || !start) {
    return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[#14213D] text-[19px] font-extrabold p-6 text-center">{!loading && !pack ? <Link to="/admin/listes" className="text-[#0D47A1] underline">Cette liste n'existe plus</Link> : <Loading />}</div>;
  }
  if (!pack) return <div className="h-full grid place-items-center bg-[#F3F6FB]"><Link to="/admin/listes" className="text-[19px] font-extrabold text-[#0D47A1] underline">Cette liste n'existe plus</Link></div>;

  const items = withPrices(edited || start, products, variantBarcodeIndex);
  const set = next => setEdited(next);
  const change = (n, data) => set(items.map((i, x) => (x === n ? { ...i, ...data } : i)));
  const todo = items.filter(i => !ready(i)).length;
  const off = rate === null ? {} : { discountType: 'percent', discountValue: Number(rate.replace(',', '.')) || 0 };
  const totals = packTotals(items, { ...pack, ...off });
  const shownRate = rate ?? (discountOf(totals) ? String(discountOf(totals)).replace('.', ',') : '');
  const unpriced = items.filter(i => !noProduct(i) && !i.unitPrice).length;
  const live = pack.status !== 'draft';

  function pick(product) {
    if (picking === 'new') set([...items, itemOf(product, { quantity: 1, listText: '' })]);
    else change(picking, { ...itemOf(product), quantity: items[picking].quantity, listText: items[picking].listText, check: false });
    setPicking(null);
  }

  async function save(status) {
    if (items.some(i => !i.quantity)) { toast('Une quantité est vide', 'error'); return; }
    if (off.discountValue > 90) { toast('La remise est trop grande', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setSaving(true);
    try {
      const kept = new Set(items.map(i => i.id).filter(Boolean));
      const clean = items.map(i => ({ ...i, name: i.name || i.listText }));
      await savePackItems(id, clean, saved.filter(i => !kept.has(i.id)).map(i => i.id));
      await updatePack(id, { ...totals, ...off, status, listLines: [] });
      const s = await getDocs(query(collection(db, 'packs', id, 'packItems'), orderBy('order')));
      setSaved(s.docs.map(d => ({ id: d.id, ...d.data() })));
      setEdited(null);
      setRate(null);
      toast(status === 'active' ? 'Pack en ligne sur le site' : 'Liste enregistrée');
    } catch (err) {
      console.error(err);
      toast("La liste n'a pas été enregistrée. Réessayez.", 'error');
    } finally { setSaving(false); }
  }

  async function remove() {
    if (!navigator.onLine) { toast('Il faut internet pour supprimer', 'error'); return; }
    if (!window.confirm(`Supprimer la liste ${shortGrade(pack.grade) || pack.name} ? Elle disparaît aussi du site. Les sacs déjà faits ne changent pas.`)) return;
    setSaving(true);
    try { await deletePack(id); toast('Liste supprimée'); navigate('/admin/listes'); } catch (err) { console.error(err); toast("La liste n'a pas été supprimée. Réessayez.", 'error'); setSaving(false); }
  }

  async function print() {
    try { await printList(pack.listImage); } catch (err) { console.error(err); toast("La feuille ne s'ouvre pas. Vérifiez internet.", 'error'); }
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white px-3 py-3 md:px-6 flex items-center gap-2">
        <Link to="/admin/listes" aria-label="Toutes les listes" className="press w-11 h-11 shrink-0 grid place-items-center rounded-xl"><ArrowLeft size={24} /></Link>
        <h1 className="flex-1 min-w-0 text-[20px] md:text-[24px] font-black leading-tight">{shortGrade(pack.grade) || pack.name} <span className="block md:inline text-[15px] md:text-[17px] font-bold text-[#DCE8FA]"><bdi>{pack.schoolName}</bdi> {pack.year}</span></h1>
        {pack.listImage && <button onClick={print} className="press h-12 px-4 shrink-0 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-extrabold flex items-center gap-2"><Printer size={20} /> Imprimer</button>}
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden lg:grid lg:grid-cols-2">
        <section aria-label="Feuille de l'école" className="p-3.5 lg:p-6 lg:overflow-y-auto">
          {pack.listImage
            ? <button onClick={() => setBig(true)} className="block w-full"><img src={pack.listImage} alt={`Liste ${shortGrade(pack.grade)} ${pack.schoolName}`} className="w-full max-h-[38vh] lg:max-h-none object-cover object-top rounded-2xl bg-white" /></button>
            : <p className="bg-white rounded-2xl p-6 text-center text-[16px] font-bold text-[#52617A]">Pas encore de feuille. Ajoutez le PDF depuis la page Listes.</p>}
        </section>
        <section aria-label="Articles" className="p-3.5 pt-0 lg:p-6 lg:pl-0 lg:overflow-y-auto">
          {isAdmin && items.length > 0 && <p className="mb-2.5 text-[16px] font-extrabold">{todo ? <span className="text-[#A33B00]">{todo} ligne{todo > 1 ? 's' : ''} à vérifier, en jaune</span> : <span className="text-[#1B6B3A]">Toutes les lignes ont leur produit</span>}</p>}
          {isAdmin && unpriced > 0 && <p className="mb-2.5 bg-[#FFF1C2] rounded-xl px-4 py-3 text-[15px] font-extrabold">{unpriced} article{unpriced > 1 ? 's' : ''} sans prix : le total est trop bas. Mettez le prix dans Produits, il s'ajoute ici tout seul.</p>}
          {!items.length && <p className="bg-white rounded-2xl p-6 text-center text-[16px] font-bold text-[#52617A]">Pas encore d'articles.</p>}
          {isAdmin && items.length > 0 && <p className="mb-2.5 text-[15px] font-bold text-[#52617A]">Cadenas fermé : obligatoire. Ouvert : le parent peut le décocher ou le changer sur le site.</p>}
          <ul className="flex flex-col gap-2">
            {items.map((i, n) => <Line key={i.id || `${n}-${i.listText}`} item={i} locked={isLocked(i, products.find(p => p.id === i.productId))} canEdit={isAdmin} onChange={d => change(n, d)} onPick={() => setPicking(n)} onRemove={() => set(items.filter((_, x) => x !== n))} />)}
          </ul>
          {isAdmin && <button onClick={() => setPicking('new')} className="press mt-2.5 w-full h-14 rounded-2xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] text-[17px] font-extrabold flex items-center justify-center gap-2"><Plus size={21} /> Ajouter un article</button>}
          {isAdmin && <button disabled={saving} onClick={remove} className="press mt-2 min-h-11 text-[15px] font-extrabold text-[#B3261E] disabled:opacity-50">Supprimer cette liste</button>}
        </section>
      </div>

      {isAdmin && (
        <footer className="shrink-0 bg-white border-t border-[#E4EAF4] px-4 py-3 md:px-6 flex flex-wrap items-center gap-2">
          <div className="basis-full sm:basis-auto sm:flex-1 flex sm:block items-baseline justify-between"><span className="text-[14px] font-bold text-[#52617A]">{items.length} articles{live ? ', en ligne' : ''}</span><div className="text-[22px] leading-tight font-black tabular-nums">{totals.packPrice < totals.totalItemsPrice && <s className="mr-2 text-[16px] font-bold text-[#52617A]">{formatPrice(totals.totalItemsPrice)}</s>}{formatPrice(totals.packPrice)}</div></div>
          <label className="h-14 pl-4 pr-3 rounded-2xl border border-[#C9D5E8] focus-within:border-[#0D47A1] flex items-center gap-1.5 text-[16px] font-extrabold">Remise<input inputMode="decimal" value={shownRate} placeholder="0" aria-label="Remise en %" onFocus={e => e.target.select()} onChange={e => setRate(e.target.value.replace(/[^\d.,]/g, ""))} className="w-12 h-11 text-right text-[18px] font-black tabular-nums outline-none" />%</label>
          <button disabled={saving} onClick={() => save('draft')} className="press flex-1 sm:flex-none h-14 px-5 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold disabled:opacity-50">{live ? 'Retirer du site' : 'Enregistrer'}</button>
          <button disabled={saving || todo > 0 || !items.length} onClick={() => save('active')} className="press flex-1 sm:flex-none h-14 px-5 rounded-2xl bg-[#FFC107] text-[17px] font-black disabled:opacity-50">{saving ? 'Un instant...' : live ? 'Mettre à jour' : 'Mettre sur le site'}</button>
        </footer>
      )}
      {picking !== null && <PickProduct line={picking === 'new' ? null : items[picking]} products={products} onPick={pick} onClose={() => setPicking(null)} />}
      {big && <div className="fixed inset-0 z-[70] bg-black/80 overflow-auto p-2" onClick={() => setBig(false)}><button autoFocus className="fixed top-3 right-3 h-12 px-5 rounded-xl bg-white text-[16px] font-extrabold">Fermer</button><img src={pack.listImage} alt="Liste agrandie" className="w-[180vw] max-w-none md:w-full md:max-w-[1100px] mx-auto bg-white" /></div>}
    </div>
  );
}
