import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Library, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../hooks/useCategories';
import { useProducts } from '../hooks/useProducts';
import BulkPrice from '../components/products/BulkPrice';
import ProductRow from '../components/products/ProductRow';
import ProductSheet from '../components/products/ProductSheet';
import SeriesSheet from '../components/products/SeriesSheet';
import ShelfFields from '../components/products/ShelfFields';
import { NO_SHELF, shelfOfProduct, useShelfText } from '../hooks/useShelfText';
import Sheet from '../components/caisse/Sheet';
import { NotFoundDrawing } from '../components/Drawings';
import SearchField from '../components/SearchField';
import { useToast } from '../components/Toast';
import { searchProducts } from '../lib/codes';
import { formatPrice } from '../lib/pricing';
import { duplicateGroups, guessProduct, hasNoCode, hasNoShelf, isSoldAtLoss, isUnpriced, pricePlan, shelf as shelfData } from '../lib/productSmart';
import { shrinkImage } from '../lib/shrinkImage';
import { uploadProductImage } from '../lib/uploadImage';

const STEP = 60;
const VIEWS = [
  { v: 'all', l: 'Tous' },
  { v: 'price', l: 'Sans prix', done: 'Tous vos produits ont un prix' },
  { v: 'code', l: 'Sans code', done: 'Tous vos produits ont un code' },
  { v: 'photo', l: 'Sans photo', done: 'Tous vos produits ont une photo' },
  { v: 'shelf', l: 'Sans catégorie', done: 'Tous vos produits ont une catégorie' },
  { v: 'dup', l: 'Doublons', done: 'Aucun produit en double' },
  { v: 'loss', l: 'Vendus à perte', admin: true, done: "Aucun produit sous son prix d'achat" },
];
const looksLikeCode = s => /^\S{3,}$/.test(s) && /\d/.test(s);
const selectCls = 'h-11 min-w-0 rounded-xl bg-white px-3 text-[15px] font-extrabold outline-none focus:ring-2 focus:ring-[#0D47A1]';

// Kept while the page is closed, to come back to the same place.
let memory = { q: '', view: 'all', cat: '', edition: '', shown: STEP, top: 0 };

export default function Products() {
  const { isAdmin } = useAuth();
  const { products, loading, variantBarcodeIndex, getCost, costsLoaded, findCode, savePrices, updateMany } = useProducts();
  const { mainCategories, categories } = useCategories();
  const shelfText = useShelfText();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState(memory.q);
  const [view, setView] = useState(memory.view);
  const [cat, setCat] = useState(memory.cat);
  const [edition, setEdition] = useState(memory.edition);
  const [shown, setShown] = useState(memory.shown);
  const [picked, setPicked] = useState(() => new Set());
  const [sheet, setSheet] = useState(() => (location.state?.newCode ? { add: { code: location.state.newCode }, back: true } : null));
  const [bulkShelf, setBulkShelf] = useState(NO_SHELF);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => { memory = { ...memory, q, view, cat, edition, shown }; }, [q, view, cat, edition, shown]);
  useEffect(() => { if (!loading && memory.top && boxRef.current) boxRef.current.scrollTop = memory.top; }, [loading]);
  useEffect(() => { if (location.state?.newCode) navigate('.', { replace: true, state: null }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Like the caisse: a scan always lands in the search field.
  useEffect(() => {
    const onKey = e => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ' || document.querySelector('.caisse-sheet')) return;
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const variantsOf = useMemo(() => { const m = new Map(); variantBarcodeIndex.forEach(v => m.set(v.productId, [...(m.get(v.productId) || []), v])); return m; }, [variantBarcodeIndex]);
  const groups = useMemo(() => duplicateGroups(products), [products]);
  const lacks = useMemo(() => ({
    price: p => isUnpriced(p, variantsOf.get(p.id)),
    code: p => hasNoCode(p, variantsOf.get(p.id)),
    photo: p => !p.mainImage,
    shelf: hasNoShelf,
    loss: p => isAdmin && isSoldAtLoss(p, getCost(p)),
  }), [variantsOf, isAdmin, getCost]);
  const count = useMemo(() => ({ all: products.length, dup: groups.length, ...Object.fromEntries(Object.entries(lacks).map(([k, f]) => [k, products.filter(f).length])) }), [products, groups, lacks]);
  const editions = useMemo(() => [...new Set(products.map(p => p.manuelInfo?.edition).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);

  const variantsReady = variantBarcodeIndex.length > 0;
  // The list is made when the search or the filter changes, not at each save: a
  // row that was just fixed stays in its place, in green.
  const ids = useMemo(() => {
    const found = searchProducts(q, products).filter(p => {
      if (cat === 'manuels' ? !p.isManuel : cat && (p.isManuel || (p.categoryPath?.[0] !== cat && p.categoryId !== cat))) return false;
      return !edition || p.manuelInfo?.edition === edition;
    });
    return (lacks[view] ? found.filter(lacks[view]) : found).map(p => p.id);
  }, [q, view, cat, edition, products.length, costsLoaded, variantsReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const list = ids.map(id => byId.get(id)).filter(Boolean);
  const visible = list.slice(0, shown);
  const mode = lacks[view] ? view : null;
  const guesses = useMemo(() => (view === 'shelf' ? new Map(ids.slice(0, shown).map(id => byId.get(id)).filter(p => p && hasNoShelf(p)).map(p => [p.id, guessProduct(p.name, products, p.id)])) : new Map()), [view, ids, shown, byId, products]);
  const chosen = list.filter(p => picked.has(p.id));

  function reset(fn) { fn(); setShown(STEP); setPicked(new Set()); if (boxRef.current) boxRef.current.scrollTop = 0; }
  const check = id => setPicked(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  function handleCode(raw) {
    const hit = findCode(raw);
    if (hit) { reset(() => setQ('')); setSheet({ id: hit.product.id }); return; }
    const found = searchProducts(raw, products);
    if (found.length === 1) { setSheet({ id: found[0].id }); return; }
    if (found.length) { reset(() => setQ(raw)); return; }
    reset(() => setQ(''));
    setSheet({ add: looksLikeCode(raw) ? { code: raw } : { name: raw } });
  }

  // Quick changes of one row. Each gives back what is wrong, or nothing.
  async function run(fn) {
    if (!navigator.onLine) return "Pas d'internet";
    try { await fn(); return ''; } catch (err) { console.error(err); return 'Pas enregistré'; }
  }
  const setPrice = (p, n) => run(() => savePrices([pricePlan(p, variantsOf.get(p.id) || [], () => n)]));
  const setCode = (p, code) => {
    const used = findCode(code);
    if (used) return used.product.id === p.id ? '' : `Code de ${used.product.name}`;
    return run(() => updateMany([{ id: p.id, data: /^\d{8,}$/.test(code) && !p.barcode ? { barcode: code } : { codes: [...(p.codes || []), code] } }]));
  };
  async function setPhoto(p, file) {
    const problem = await run(async () => updateMany([{ id: p.id, data: { mainImage: await uploadProductImage(p.id, await shrinkImage(file)) } }]));
    if (problem) toast(`La photo n'est pas partie : ${problem}`, 'error');
  }
  async function accept(p) {
    const problem = await run(() => updateMany([{ id: p.id, data: shelfData(guesses.get(p.id)) }]));
    if (problem) toast(problem, 'error');
  }
  async function many(changes, said) {
    setBusy(true);
    const problem = await run(() => updateMany(changes));
    setBusy(false);
    if (problem) { toast(problem, 'error'); return; }
    toast(said);
    setPicked(new Set());
    setSheet(null);
  }

  const meta = p => {
    const s = shelfOfProduct(p);
    return s.manuel ? [s.grade?.split(' / ')[0], s.subject, s.edition].filter(Boolean).join(' · ') : shelfText({ ...s, subcategoryId: categories.some(c => c.id === s.subcategoryId) ? s.subcategoryId : '' });
  };
  const mixed = p => p.hasVariants && new Set((variantsOf.get(p.id) || []).map(v => v.priceSell || 0)).size > 1;
  const current = VIEWS.find(x => x.v === view);
  const opened = sheet?.id && byId.get(sheet.id);
  const closeAdd = () => { const back = sheet?.back; setSheet(null); if (back) navigate(-1); };

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] px-3.5 py-4 md:px-8">
        <div className="max-w-[1060px] mx-auto flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="flex-1 text-white text-[26px] font-black leading-none">Produits</h1>
            <button onClick={() => setSheet({ series: true })} className="press h-12 px-4 rounded-xl bg-white/15 text-white text-[16px] font-extrabold flex items-center gap-2"><Library size={20} /> Série</button>
            <button onClick={() => setSheet({ add: {} })} className="press h-12 px-4 rounded-xl bg-[#FFC107] text-[16px] font-black flex items-center gap-2"><Plus size={21} /> Nouveau</button>
          </div>
          <SearchField value={q} inputRef={searchRef} onChange={v => reset(() => setQ(v))} onCode={handleCode} placeholder="Scanner, nom ou code" />
        </div>
      </header>

      <div ref={boxRef} onScroll={e => { memory.top = e.currentTarget.scrollTop; }} className="flex-1 min-h-0 overflow-y-auto">
        <div className={`max-w-[1124px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5`}>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="À corriger">
            {VIEWS.filter(x => (!x.admin || isAdmin) && (x.v === 'all' || x.v === view || count[x.v] > 0)).map(x => (
              <button key={x.v} aria-pressed={view === x.v} onClick={() => reset(() => setView(x.v))} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold whitespace-nowrap ${view === x.v ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{x.l} <span className={view === x.v || x.v === 'all' ? '' : 'text-[#A33B00]'}>{count[x.v]}</span></button>
            ))}
          </div>
          {view !== 'dup' && (
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <select value={cat} onChange={e => reset(() => { setCat(e.target.value); setEdition(''); })} aria-label="Catégorie" className={`${selectCls} flex-1 sm:flex-none`}><option value="">Toutes les catégories</option><option value="manuels">Manuels scolaires</option>{mainCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <select value={edition} onChange={e => reset(() => setEdition(e.target.value))} aria-label="Éditeur" className={`${selectCls} flex-1 sm:flex-none`}><option value="">Tous les éditeurs</option>{editions.map(b => <option key={b}>{b}</option>)}</select>
              {list.length > 0 && <label className="min-h-11 flex items-center gap-2.5 px-1 text-[15px] font-extrabold col-span-2 sm:ml-auto"><input type="checkbox" checked={chosen.length === list.length} onChange={e => setPicked(e.target.checked ? new Set(ids) : new Set())} className="w-5 h-5 accent-[#0D47A1]" /> Tout choisir ({list.length})</label>}
            </div>
          )}
          {mode === 'price' && list.length > 0 && <p className="text-[15px] font-bold text-[#52617A]">Tapez le prix, puis Entrée pour passer au suivant.</p>}
          {mode === 'code' && list.length > 0 && <p className="text-[15px] font-bold text-[#52617A]">Touchez la case et scannez l'article. S'il n'a pas de code-barres, tapez un code court, comme cca5.</p>}

          {loading && <p className="py-12 text-center text-[17px] font-bold text-[#52617A]">Chargement des produits...</p>}

          {!loading && view === 'dup' && (groups.length ? groups.map(g => (
            <section key={g.key} className="bg-white rounded-2xl p-4 flex flex-col gap-1">
              <h2 className="text-[15px] font-extrabold text-[#A33B00] break-all">{g.why}</h2>
              {g.products.map(p => <button key={p.id} onClick={() => setSheet({ id: p.id })} className="press min-h-12 py-1.5 flex items-center gap-3 text-left border-t border-[#E4EAF4]"><span className="flex-1 min-w-0"><span className="block text-[16px] font-extrabold underline"><bdi>{p.name}</bdi></span><span className="block text-[14px] font-bold text-[#52617A] break-words"><bdi>{[meta(p), p.barcode, ...(p.codes || [])].filter(Boolean).join(' · ')}</bdi></span></span><span className="text-right shrink-0 text-[14px] font-bold text-[#52617A]"><b className="block text-[17px] font-black tabular-nums text-[#14213D]">{p.basePriceSell ? formatPrice(p.basePriceSell) : 'Sans prix'}</b>stock {p.countedAt ? p.totalStock ?? 0 : '?'}</span></button>)}
              {!g.key.startsWith('c:') && <button disabled={busy} onClick={() => many(g.products.map(p => ({ id: p.id, data: { dupOk: [...new Set([...(p.dupOk || []), g.key])] } })), 'Retiré des doublons')} className="press self-start min-h-11 mt-1 text-[15px] font-extrabold text-[#0D47A1] underline">Ce sont deux articles différents</button>}
            </section>
          )) : <Empty title={current.done} />)}

          {!loading && view !== 'dup' && (list.length ? (
            <ul className="flex flex-col gap-2">
              {visible.map(p => {
                const g = guesses.get(p.id);
                return <ProductRow key={p.id} product={p} mode={mode} fixed={mode && !lacks[mode](p)} meta={meta(p)} mixed={mixed(p)} cost={mode === 'loss' ? getCost(p) : 0} suggestion={g ? shelfText({ ...NO_SHELF, ...g }) : ''}
                  checked={picked.has(p.id)} onCheck={check} onOpen={x => setSheet({ id: x.id })} onPrice={setPrice} onCode={setCode} onPhoto={setPhoto} onAccept={accept} />;
              })}
            </ul>
          ) : (
            <Empty title={q || cat || edition ? 'Aucun produit trouvé' : current.done || 'Pas encore de produit'}>
              {q && <button onClick={() => { const t = q.trim(); setSheet({ add: looksLikeCode(t) ? { code: t } : { name: t } }); }} className="press min-h-14 px-6 rounded-2xl bg-[#FFC107] text-[17px] font-black">Ajouter « <bdi>{q.trim()}</bdi> »</button>}
            </Empty>
          ))}
          {view !== 'dup' && list.length > shown && <button onClick={() => setShown(n => n + STEP)} className="press h-14 rounded-2xl bg-white text-[17px] font-extrabold text-[#0D47A1]">Voir plus ({list.length - shown})</button>}
        </div>
      </div>

      {chosen.length > 0 && (
        <div role="region" aria-label="Produits choisis" className="shrink-0 bg-[#14213D] text-white px-3.5 py-3 md:px-8">
          <div className="max-w-[1060px] mx-auto flex flex-wrap items-center gap-2">
            <span className="flex-1 min-w-[110px] text-[17px] font-black">{chosen.length} choisi{chosen.length > 1 ? 's' : ''}</span>
            <button onClick={() => setSheet({ price: true })} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black">Prix</button>
            <button onClick={() => { setBulkShelf(NO_SHELF); setSheet({ shelf: true }); }} className="press h-12 px-4 rounded-xl bg-white/15 text-[16px] font-extrabold">Catégorie</button>
            {chosen.some(p => p.isVisible === false) && <button disabled={busy} onClick={() => many(chosen.filter(p => p.isVisible === false).map(p => ({ id: p.id, data: { isVisible: true } })), 'Visibles sur le site')} className="press h-12 px-4 rounded-xl bg-white/15 text-[16px] font-extrabold">Montrer sur le site</button>}
            {chosen.some(p => p.isVisible !== false) && <button disabled={busy} onClick={() => many(chosen.filter(p => p.isVisible !== false).map(p => ({ id: p.id, data: { isVisible: false } })), 'Cachés du site')} className="press h-12 px-4 rounded-xl bg-white/15 text-[16px] font-extrabold">Cacher du site</button>}
            <button onClick={() => setPicked(new Set())} aria-label="Ne plus rien choisir" className="press w-12 h-12 rounded-xl bg-white/15 grid place-items-center"><X size={22} /></button>
          </div>
        </div>
      )}

      {sheet?.add && <ProductSheet key={`${sheet.add.code || ''}-${sheet.add.name || ''}`} start={sheet.add} stay={!sheet.back} onClose={closeAdd} onOpen={p => setSheet({ id: p.id })} />}
      {opened && <ProductSheet key={opened.id} product={opened} onClose={() => setSheet(null)} onOpen={p => setSheet({ id: p.id })} />}
      {sheet?.series && <SeriesSheet onClose={() => setSheet(null)} onDone={() => setSheet(null)} />}
      {sheet?.price && chosen.length > 0 && <BulkPrice products={chosen} onClose={() => setSheet(null)} onDone={() => { setSheet(null); setPicked(new Set()); }} />}
      {sheet?.shelf && (
        <Sheet title={`Catégorie de ${chosen.length} produit${chosen.length > 1 ? 's' : ''}`} onClose={() => setSheet(null)} wide>
          <ShelfFields value={bulkShelf} onChange={setBulkShelf} manuels={false} />
          {chosen.some(p => p.isManuel) && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">{chosen.filter(p => p.isManuel).length} sont des manuels scolaires. Ils gardent leur place.</p>}
          <button disabled={busy || !bulkShelf.categoryId || chosen.every(p => p.isManuel)} onClick={() => many(chosen.filter(p => !p.isManuel).map(p => ({ id: p.id, data: { categoryId: bulkShelf.categoryId, categoryPath: [bulkShelf.categoryId, bulkShelf.subcategoryId].filter(Boolean), subcategory: bulkShelf.subcategoryId } })), 'Catégorie changée')} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">Changer</button>
        </Sheet>
      )}
    </div>
  );
}

function Empty({ title, children }) {
  return <div className="py-12 px-6 flex flex-col items-center gap-4 text-center"><NotFoundDrawing /><p className="text-[19px] font-extrabold">{title}</p>{children}</div>;
}
