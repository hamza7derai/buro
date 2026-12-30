import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, query, where, onSnapshot, writeBatch } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useProducts } from '../hooks/useProducts';
import { useToast } from '../components/Toast';
import SearchField from '../components/SearchField';
import { NotFoundDrawing } from '../components/Drawings';
import { searchProducts } from '../lib/codes';
import { stockLevel, isCounted } from '../lib/stock';
import { isMade } from '../lib/compose';
import Inside from '../components/products/Inside';
import { formatPrice } from '../lib/pricing';
import { MOVE_LABELS } from '../lib/stockMoves';
import Loading from '../components/Loading';

const STEP = 40;
const FILTERS = [
  { v: 'all', l: 'Tout' },
  { v: 'low', l: 'Presque fini' },
  { v: 'out', l: 'Épuisé' },
  { v: 'unknown', l: 'À compter' },
  { v: 'error', l: 'À vérifier' }, // under zero: shown only when there are some
];

function shortCode(p) {
  return p.codes?.[0] || p.barcode || '';
}

function History({ product }) {
  const [moves, setMoves] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'stockMovements'), where('productId', '==', product.id));
    return onSnapshot(q, snap => {
      const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setMoves(rows.sort((a, b) => (b.createdAt?.seconds || Infinity) - (a.createdAt?.seconds || Infinity)));
    }, err => { console.error(err); setFailed(true); });
  }, [product.id]);

  if (failed) return <p className="text-[15px] font-semibold text-[#B3261E]">L'historique n'a pas pu être chargé.</p>;
  if (!moves) return <p className="text-[15px] font-semibold text-[#52617A]"><Loading /></p>;
  if (!moves.length) return <p className="text-[15px] font-semibold text-[#52617A]">Aucun changement pour le moment.</p>;

  return (
    <ul className="flex flex-col">
      {moves.slice(0, 60).map(m => (
        <li key={m.id} className="flex items-baseline gap-3 py-2.5 border-t border-[#E4EAF4] first:border-t-0">
          <div className="flex-1 min-w-0">
            <div className="text-[16px] font-extrabold">{MOVE_LABELS[m.type] || m.type}</div>
            <div className="text-[14px] font-semibold text-[#52617A] break-words">
              {[
                m.createdAt?.seconds && new Date(m.createdAt.seconds * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }),
                m.by, m.ref, m.pack && `dans ${m.pack.name}`, m.variantLabel, m.note,
              ].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className={`text-[19px] font-black tabular-nums ${m.delta < 0 ? 'text-[#A33B00]' : 'text-[#0D47A1]'}`}>{m.delta > 0 ? `+${m.delta}` : m.delta === 0 ? '=' : `−${-m.delta}`}</div>
            {m.after !== undefined && <div className="text-[14px] font-bold text-[#52617A]">compté {m.after}</div>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function LossForm({ product, onDone }) {
  const { moveStock } = useProducts();
  const toast = useToast();
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(e) {
    e.preventDefault();
    const n = parseInt(qty);
    if (!(n > 0)) { toast('Entrez une quantité', 'error'); return; }
    setSaving(true);
    try {
      const batch = writeBatch(db);
      moveStock(batch, [{ productId: product.id, delta: -n }], { type: 'loss', note: note.trim() });
      await batch.commit();
      toast('Perte enregistrée');
      onDone();
    } catch (err) {
      console.error(err);
      toast("La perte n'a pas été enregistrée", 'error');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col gap-3">
      <label className="text-[15px] font-bold text-[#52617A] flex flex-col gap-1">
        Quantité perdue ou abîmée
        <input type="number" inputMode="numeric" min="1" value={qty} onChange={e => setQty(e.target.value)} className="h-12 rounded-xl border border-[#C9D5E8] bg-white px-3 text-[19px] font-extrabold text-[#14213D]" />
      </label>
      <label className="text-[15px] font-bold text-[#52617A] flex flex-col gap-1">
        Raison (facultatif)
        <input value={note} onChange={e => setNote(e.target.value)} className="h-12 rounded-xl border border-[#C9D5E8] bg-white px-3 text-[17px] font-bold text-[#14213D]" />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onDone} className="press h-12 rounded-xl border border-[#C9D5E8] bg-white font-extrabold text-[16px]">Annuler</button>
        <button disabled={saving} className="press h-12 rounded-xl bg-[#14213D] text-white font-extrabold text-[16px] disabled:opacity-50">Enregistrer</button>
      </div>
    </form>
  );
}

// A sealed pack has its own code and quantity. Opening one turns it into the
// separate books it holds.
function SetParts({ product }) {
  const { products, moveStock } = useProducts();
  const { isManager } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const parts = product.setParts.map(id => products.find(p => p.id === id)).filter(Boolean);

  async function open() {
    if (!window.confirm('Ouvrir un pack ? Il sera remplacé par ses livres, à vendre séparément.')) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      moveStock(batch, [{ productId: product.id, delta: -1 }, ...parts.map(p => ({ productId: p.id, delta: 1 }))], { type: 'open', note: product.name });
      await batch.commit();
      toast('Pack ouvert');
    } catch (err) {
      console.error(err);
      toast("Le pack n'a pas été ouvert. Vérifiez internet.", 'error');
    } finally { setSaving(false); }
  }

  return (
    <div className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col gap-2">
      <h3 className="text-[16px] font-black">Ses livres vendus séparément</h3>
      {parts.map(p => <div key={p.id} className="flex justify-between gap-3 text-[16px] font-bold"><bdi>{p.name}</bdi><span className="font-black tabular-nums">{isCounted(p) ? (p.totalStock ?? 0) : '?'}</span></div>)}
      {isManager && <button disabled={saving} onClick={open} className="press h-12 mt-1 rounded-xl bg-white border border-[#C9D5E8] font-extrabold text-[16px] disabled:opacity-50">Ouvrir un pack</button>}
    </div>
  );
}

function Sheet({ product, onClose }) {
  const { isManager } = useAuth();
  const [loss, setLoss] = useState(false);
  const level = stockLevel(product);

  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] bg-[#14213D]/50 flex items-end md:items-center justify-center" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={product.name} onClick={e => e.stopPropagation()} className="sheet-up bg-white w-full md:max-w-[520px] max-h-[88dvh] rounded-t-3xl md:rounded-3xl p-5 overflow-y-auto flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-[21px] font-black leading-tight">{product.name}</h2>
            <p className="text-[15px] font-bold text-[#52617A] mt-1 break-all">{[formatPrice(product.basePriceSell), ...(product.codes || []), product.barcode].filter(Boolean).join(' · ')}</p>
          </div>
          <button onClick={onClose} aria-label="Fermer" className="press w-11 h-11 shrink-0 rounded-xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><X size={22} /></button>
        </div>
        <div className="flex items-baseline gap-3" style={{ color: level.color }}>
          <span className="text-[56px] leading-none font-black tabular-nums tracking-tight">{isCounted(product) ? (product.totalStock ?? 0) : '?'}</span>
          <span className="text-[17px] font-extrabold">{level.label}{!isCounted(product) && ` (ancien chiffre : ${product.totalStock ?? 0})`}</span>
        </div>
        {isMade(product) && <Inside product={product} />}
        {isManager && !isMade(product) && (loss ? <LossForm product={product} onDone={() => setLoss(false)} /> : (
          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/admin/comptage" state={{ productId: product.id }} className="press h-[52px] rounded-xl bg-[#FFC107] text-[#14213D] font-black text-[17px] flex items-center justify-center">Compter</Link>
            <button onClick={() => setLoss(true)} className="press h-[52px] rounded-xl border border-[#C9D5E8] font-extrabold text-[16px]">Perte</button>
          </div>
        ))}
        {product.setParts?.length > 0 && <SetParts product={product} />}
        {isManager && !isMade(product) && <div><h3 className="text-[17px] font-black mb-1">Historique</h3><History product={product} /></div>}
      </section>
    </div>
  );
}

export default function Stock() {
  const { products, loading, findCode } = useProducts();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(useLocation().state?.filter || 'all'); // asked by the dashboard
  const [shown, setShown] = useState(STEP);
  const [openId, setOpenId] = useState(null);

  const results = useMemo(() => {
    const list = searchProducts(q, products);
    return filter === 'all' ? list : list.filter(p => stockLevel(p).key === filter);
  }, [q, products, filter]);
  const open = openId && products.find(p => p.id === openId);

  function search(value) { setQ(value); setShown(STEP); }

  function handleCode(code) {
    const hit = findCode(code);
    if (hit) { setQ(''); setOpenId(hit.product.id); } else search(code);
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] px-5 pt-6 pb-5 md:px-8 sticky top-0 z-10">
        <div className="max-w-[760px] mx-auto flex flex-col gap-4">
          <h1 className="text-white text-[28px] font-black leading-none tracking-tight">Il en reste combien<span className="text-[#FFC107]"> ?</span></h1>
          <SearchField value={q} onChange={search} onCode={handleCode} />
        </div>
      </header>
      <main className="max-w-[760px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrer">
          {FILTERS.filter(f => f.v !== 'error' || filter === 'error' || products.some(p => stockLevel(p).key === 'error')).map(f => (
            <button key={f.v} aria-pressed={filter === f.v} onClick={() => { setFilter(f.v); setShown(STEP); }} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold whitespace-nowrap ${filter === f.v ? 'bg-[#14213D] text-white' : 'bg-white text-[#14213D]'}`}>{f.l}</button>
          ))}
        </div>
        {loading && <p className="py-10 text-center text-[16px] font-bold text-[#52617A]">Chargement des produits...</p>}
        {!loading && results.length === 0 && (
          <div className="py-12 px-6 flex flex-col items-center gap-3.5 text-center">
            <NotFoundDrawing />
            <div className="text-[19px] font-extrabold">Aucun article ici</div>
            <div className="text-[16px] font-semibold text-[#52617A]">{q ? 'Essayez un autre mot, ou un code.' : 'Rien dans cette liste pour le moment.'}</div>
          </div>
        )}
        {results.slice(0, shown).map(p => {
          const level = stockLevel(p);
          return (
            <button key={p.id} onClick={() => setOpenId(p.id)} className="item-rise press bg-white rounded-2xl px-4 py-3.5 flex items-center gap-3.5 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-[17px] font-extrabold leading-tight">{p.name}</span>
                <span className="block text-[15px] font-bold text-[#52617A] mt-0.5 break-all">{[formatPrice(p.basePriceSell), shortCode(p)].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="text-right shrink-0" style={{ color: level.color }}>
                <span className="block text-[32px] leading-none font-black tabular-nums">{isCounted(p) ? (p.totalStock ?? 0) : '?'}</span>
                <span className="block text-[14px] font-bold mt-1">{level.label}</span>
              </span>
            </button>
          );
        })}
        {results.length > shown && (
          <button onClick={() => setShown(n => n + STEP)} className="press h-12 rounded-xl bg-white font-extrabold text-[16px] text-[#0D47A1]">Voir plus ({results.length - shown})</button>
        )}
      </main>
      {open && <Sheet product={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
