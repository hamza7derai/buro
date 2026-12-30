import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Delete } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { useToast } from '../components/Toast';
import SearchField from '../components/SearchField';
import { BooksDrawing, DoneDrawing, NotFoundDrawing } from '../components/Drawings';
import CachedImage from '../components/CachedImage';
import { searchProducts } from '../lib/codes';
import { isCounted } from '../lib/stock';
import { isMade } from '../lib/compose';
import Dot from '../components/Dot';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
const press = (qty, key) => {
  if (key === '⌫') return qty.slice(0, -1);
  if (key === 'C') return '';
  return (qty + key).replace(/^0+(?=\d)/, '').slice(0, 5);
};

function ProductRow({ product, onPick, note }) {
  return (
    <button onClick={() => onPick(product)} className="item-rise press bg-[#F3F6FB] rounded-2xl px-4 py-3 text-left">
      <span className="block text-[17px] font-extrabold leading-tight">{product.name}</span>
      <span className="block text-[14px] font-bold text-[#52617A] mt-0.5 break-all">{note ?? (product.codes?.[0] || product.barcode || 'sans code')}</span>
    </button>
  );
}

function Counting({ product, onSaved, onSkip }) {
  const { countProduct, fetchVariants } = useProducts();
  const toast = useToast();
  const [qty, setQty] = useState('');
  const [byColor, setByColor] = useState(null); // null, or { [variantId]: '12' }
  const [variants, setVariants] = useState([]);
  const [saving, setSaving] = useState(false);

  async function save() {
    const byVariant = byColor && Object.fromEntries(Object.entries(byColor).map(([id, n]) => [id, parseInt(n) || 0]));
    if (!byVariant && qty === '') { toast('Tapez la quantité', 'error'); return; }
    if (byVariant && Object.values(byColor).some(n => n === '')) { toast('Remplissez chaque ligne, 0 compris', 'error'); return; }
    setSaving(true);
    try {
      const { after } = await countProduct(product, byVariant ? { byVariant } : { total: parseInt(qty) });
      onSaved(after);
    } catch (err) {
      console.error(err);
      toast('Pas enregistré. Vérifiez la connexion et réessayez.', 'error');
      setSaving(false);
    }
  }

  // A computer keyboard, or a scanner plugged into it, works too.
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });
  useEffect(() => {
    if (byColor) return;
    const onKey = e => {
      if (/^\d$/.test(e.key)) setQty(q => press(q, e.key));
      else if (e.key === 'Backspace') setQty(q => press(q, '⌫'));
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') saveRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [byColor]);

  async function openColors() {
    try {
      const list = await fetchVariants(product.id);
      setVariants(list);
      setByColor(Object.fromEntries(list.map(v => [v.id, ''])));
    } catch (err) {
      console.error(err);
      toast('Les couleurs ne se chargent pas', 'error');
    }
  }

  return (
    <>
      <section className="bg-[#F3F6FB] rounded-2xl p-4 flex gap-4 items-center">
        {product.mainImage
          ? <CachedImage src={product.mainImage} className="w-[58px] h-[72px] rounded-lg object-cover shrink-0" />
          : <span className="w-[58px] h-[72px] rounded-lg bg-[#8DB4EC] border-l-[11px] border-[#0D47A1] shrink-0" />}
        <div className="min-w-0">
          <h2 className="text-[18px] font-extrabold leading-tight">{product.name}</h2>
          <p className="text-[15px] font-bold text-[#52617A] mt-1 break-all">{[product.codes?.[0] || product.barcode, isCounted(product) && `le système dit ${product.totalStock ?? 0}`].filter(Boolean).join(' · ')}</p>
        </div>
      </section>

      {byColor ? (
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
          {variants.map(v => (
            <label key={v.id} className="flex items-center gap-3 text-[17px] font-extrabold">
              <span className="flex-1 min-w-0">{v.label}</span>
              <input inputMode="numeric" value={byColor[v.id]} onChange={e => setByColor(b => ({ ...b, [v.id]: e.target.value.replace(/\D/g, '').slice(0, 5) }))} className="w-28 h-12 rounded-xl border border-[#C9D5E8] px-3 text-right text-[20px] font-black" />
            </label>
          ))}
          <p className="text-right text-[17px] font-black pt-2">Total {Object.values(byColor).reduce((s, n) => s + (parseInt(n) || 0), 0)}</p>
        </div>
      ) : (
        <div className="flex-1 min-h-[104px] flex flex-col items-center justify-center">
          <div className="text-[16px] font-bold text-[#52617A]">Quantité totale</div>
          <output aria-live="polite" className={`text-[80px] leading-[1.05] font-black tracking-tighter tabular-nums ${qty ? '' : 'text-[#8393AC]'}`}>{qty || '0'}</output>
          {product.hasVariants && <button onClick={openColors} className="h-11 px-3 text-[15px] font-extrabold text-[#0D47A1]">Compter chaque couleur</button>}
        </div>
      )}

      {!byColor && (
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map(k => (
            <button key={k} type="button" aria-label={k === '⌫' ? 'Effacer un chiffre' : k === 'C' ? 'Tout effacer' : k} onClick={() => setQty(q => press(q, k))} className="press h-[54px] rounded-xl bg-[#EAF0FA] text-[24px] font-extrabold grid place-items-center">
              {k === '⌫' ? <Delete size={26} /> : k}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-[1fr_2fr] gap-2.5">
        <button onClick={onSkip} className="press h-[60px] rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">Annuler</button>
        <button onClick={save} disabled={saving} className="press h-[60px] rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{saving ? 'Un instant...' : 'Enregistrer'}</button>
      </div>
    </>
  );
}

export default function Count() {
  const { products: all, loading, findCode, addCode } = useProducts();
  // A pack made by the shop has no stock of its own: its articles are counted.
  const products = useMemo(() => all.filter(p => !isMade(p)), [all]);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [productId, setProductId] = useState(location.state?.productId || null);
  const [saved, setSaved] = useState(null); // { name, qty }
  const [unknownCode, setUnknownCode] = useState(''); // scanned, but no product has it
  const inputRef = useRef(null);

  const product = productId && products.find(p => p.id === productId);
  const done = products.filter(isCounted).length;
  const picking = !product && !saved;
  const results = useMemo(() => {
    const found = searchProducts(q, products);
    return (q.trim() ? found : found.filter(p => !isCounted(p))).slice(0, 30);
  }, [q, products]);

  useEffect(() => { if (picking && window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus(); }, [picking]);

  function restart() { setProductId(null); setSaved(null); setUnknownCode(''); setQ(''); }

  function handleCode(code) {
    const hit = findCode(code);
    if (hit && isMade(hit.product)) { setQ(''); toast(`${hit.product.name} ne se compte pas : comptez ce qu'il contient`, 'info'); return; }
    if (hit) { setQ(''); setProductId(hit.product.id); return; }
    // Words are a search; a code nobody knows is offered to a product.
    if (/\d/.test(code) && !/\s/.test(code)) { setUnknownCode(code); setQ(''); } else setQ(code);
  }

  async function pick(p) {
    if (unknownCode) {
      try {
        await addCode(p.id, unknownCode);
        toast(`Code ajouté à ${p.name}`);
      } catch (err) {
        console.error(err);
        toast("Le code n'a pas été ajouté", 'error');
        return;
      }
      setUnknownCode('');
    }
    setQ('');
    setProductId(p.id);
  }

  return (
    <div className="h-full bg-white text-[#14213D] overflow-y-auto">
      <div className="max-w-[480px] min-h-full mx-auto px-5 py-5 flex flex-col gap-4">
        <header>
          <div className="flex justify-between items-baseline">
            <h1 className="text-[24px] font-black">Comptage<Dot /></h1>
            <span className="text-[16px] font-extrabold text-[#0D47A1] tabular-nums">{done} sur {products.length}</span>
          </div>
          <div className="h-2 rounded-full bg-[#E4EAF4] mt-3 overflow-hidden">
            <div className="h-full rounded-full bg-[#FFC107] transition-[width] duration-500" style={{ width: `${products.length ? (done / products.length) * 100 : 0}%` }} />
          </div>
        </header>

        {picking && (
          <>
            {unknownCode && (
              <div role="status" className="bg-[#FFF6DA] rounded-2xl p-4 flex flex-col gap-3">
                <p className="text-[16px] font-extrabold break-all">Aucun produit n'a le code {unknownCode}.</p>
                <p className="text-[15px] font-semibold">S'il existe déjà, cherchez-le ci-dessous et touchez-le : le code lui sera ajouté.</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button onClick={() => setUnknownCode('')} className="press h-12 rounded-xl border border-[#C9D5E8] bg-white font-extrabold text-[15px]">Ignorer</button>
                  <button onClick={() => navigate('/admin/produits', { state: { newCode: unknownCode } })} className="press h-12 rounded-xl bg-[#14213D] text-white font-extrabold text-[15px]">Nouveau produit</button>
                </div>
              </div>
            )}
            <SearchField framed value={q} onChange={setQ} onCode={handleCode} inputRef={inputRef} placeholder="Scanner, nom ou code" />
            {loading ? <p className="py-8 text-center font-bold text-[#52617A]">Chargement des produits...</p> : results.length ? (
              <>
                <h2 className="text-[16px] font-extrabold text-[#52617A]">{q.trim() ? 'Résultats' : 'Pas encore comptés'}</h2>
                <div className="flex flex-col gap-2">{results.map(p => <ProductRow key={p.id} product={p} onPick={pick} note={q.trim() && isCounted(p) ? `déjà compté : ${p.totalStock ?? 0}` : undefined} />)}</div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-3.5 text-center py-8">
                {q.trim() ? <NotFoundDrawing /> : <BooksDrawing />}
                <div className="text-[19px] font-extrabold">{q.trim() ? 'Aucun article trouvé' : 'Tout est compté'}</div>
              </div>
            )}
          </>
        )}

        {product && !saved && (
          <Counting key={product.id} product={product} onSkip={restart} onSaved={n => setSaved({ name: product.name, qty: n })} />
        )}

        {saved && (
          <>
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 py-8">
              <DoneDrawing />
              <div role="status" className="text-[24px] font-black leading-tight">{saved.qty} enregistrés</div>
              <div className="text-[17px] font-bold text-[#52617A]">{saved.name}</div>
            </div>
            <button autoFocus onClick={restart} className="press h-16 rounded-2xl bg-[#0D47A1] text-white text-[19px] font-black">Article suivant</button>
          </>
        )}
      </div>
    </div>
  );
}
