import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, getDocs, query, where } from 'firebase/firestore';
import { Camera } from 'lucide-react';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { usePacks } from '../../hooks/usePacks';
import { useProducts } from '../../hooks/useProducts';
import { bagCode } from '../../lib/bags';
import { productCodes } from '../../lib/codes';
import { formatPrice } from '../../lib/pricing';
import { guessProduct, hasNoShelf, newProduct, pricePlan, shelf as shelfData, similarNames, slugOf, toNumber } from '../../lib/productSmart';
import { shrinkImage } from '../../lib/shrinkImage';
import { isCounted, stockLevel } from '../../lib/stock';
import { uploadProductImage } from '../../lib/uploadImage';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import ScanButton from '../ScanButton';
import Thumb from '../Thumb';
import { useToast } from '../Toast';
import PriceHistory from './PriceHistory';
import ShelfFields from './ShelfFields';
import { NO_SHELF, shelfOfProduct, useShelfText } from '../../hooks/useShelfText';

const digits = v => v.replace(/[^\d.,]/g, '').slice(0, 9);
const isBarcode = c => /^\d{8,}$/.test(c);

// One sheet for both: a new product in a few seconds, and the quick changes of
// an old one. The full form keeps everything else.
export default function ProductSheet({ product, start = {}, stay = true, onClose, onOpen, onSaved }) {
  const { isAdmin } = useAuth();
  const { products, variantBarcodeIndex, findCode, getCost, costsLoaded, createProducts, updateProductFull, savePrices, updateMany, deleteProduct } = useProducts();
  const { packs } = usePacks();
  const toast = useToast();
  const navigate = useNavigate();
  const shelfText = useShelfText();
  const idRef = useRef(product?.id || doc(collection(db, 'products')).id);

  const variants = useMemo(() => (product?.hasVariants ? variantBarcodeIndex.filter(v => v.productId === product.id) : []), [product, variantBarcodeIndex]);
  const mixed = new Set(variants.map(v => v.priceSell || 0)).size > 1;
  const costBefore = product && isAdmin ? getCost(product) : 0;

  const [name, setName] = useState(product?.name || start.name || '');
  const [code, setCode] = useState(start.code || '');
  const [price, setPrice] = useState(product?.basePriceSell ? String(product.basePriceSell) : '');
  const [cost, setCost] = useState(costBefore ? String(costBefore) : '');
  const [quantity, setQuantity] = useState('');
  const [image, setImage] = useState(product?.mainImage || '');
  const [visible, setVisible] = useState(product ? product.isVisible !== false : true);
  const [chosen, setChosen] = useState(product && !hasNoShelf(product) ? shelfOfProduct(product) : null); // null = follow the guess
  const [touched, setTouched] = useState(false);
  const [openShelf, setOpenShelf] = useState(false);
  const [sure, setSure] = useState(false); // same name, really wanted
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const formRef = useRef(null);

  const typed = useDeferredValue(name);
  const guess = useMemo(() => (chosen ? null : guessProduct(typed, products, product?.id)), [chosen, typed, products, product]);
  const alike = useMemo(() => (product && typed === product.name ? [] : similarNames(typed, products, product?.id)), [typed, products, product]);
  const place = chosen || (guess ? { ...NO_SHELF, ...guess } : NO_SHELF);
  const placed = place.manuel || place.categoryId;
  const used = code.trim() && findCode(code.trim());
  const taken = used && used.product.id !== product?.id ? used.product : null;
  const twin = alike.find(a => a.same)?.product;
  const p = toNumber(price);
  const c = toNumber(cost);
  const problem = !name.trim() ? 'Écrivez le nom' : taken ? 'Ce code est déjà pris' : p !== null && p > 99999 ? 'Ce prix est trop grand' : product?.basePriceSell > 0 && !mixed && !p ? 'Mettez un prix' : '';

  // A scanner ends with Enter: it goes to the next field, and saves from the last.
  function onKeyDown(e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'file') return;
    const fields = [...formRef.current.querySelectorAll('input[data-step]')];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) { e.preventDefault(); next.focus(); next.select?.(); }
  }

  async function pickImage(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('image');
    try { setImage(await uploadProductImage(idRef.current, await shrinkImage(file))); } catch (err) { console.error(err); toast("La photo n'est pas partie. Réessayez.", 'error'); }
    setBusy('');
  }

  async function save(e) {
    e?.preventDefault();
    if (busy || problem) { if (problem) toast(problem, 'error'); return; }
    if (twin && !sure) { setSure(true); toast('Ce nom existe déjà', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer un produit', 'error'); return; }
    setBusy('save');
    const id = idRef.current;
    try {
      if (!product) {
        const q = quantity === '' ? null : parseInt(quantity, 10);
        const data = newProduct({ name, code, price: p, quantity: q, image, isVisible: visible, ...place });
        await createProducts([{ id, data, cost: isAdmin ? c || 0 : null, counted: q !== null }]);
        onSaved?.({ id, ...data });
        if (!stay) { onClose(); return; }
        // Ready for the next one.
        setMessage(`${name.trim()} ajouté`);
        idRef.current = doc(collection(db, 'products')).id;
        setName(''); setCode(''); setPrice(''); setCost(''); setQuantity(''); setImage(''); setChosen(null); setTouched(false); setOpenShelf(false); setSure(false);
        setTimeout(() => formRef.current?.querySelector('input[data-step]')?.focus(), 0);
      } else {
        const add = code.trim();
        const data = {
          ...(name.trim() !== product.name && { name: name.trim(), slug: slugOf(name) }),
          ...(add && (isBarcode(add) && !product.barcode ? { barcode: add } : { codes: [...(product.codes || []), add] })),
          ...(image !== (product.mainImage || '') && { mainImage: image }),
          ...(visible !== (product.isVisible !== false) && { isVisible: visible }),
          ...((touched || (hasNoShelf(product) && placed)) && { ...shelfData({ ...place, year: product.manuelInfo?.year || '' }), ...(product.isPack && !place.manuel && { type: 'pack' }) }),
        };
        const newCost = isAdmin && costsLoaded && (c || 0) !== costBefore ? c || 0 : null;
        if (!mixed && (p || 0) !== (product.basePriceSell || 0)) await savePrices([pricePlan(product, variants, () => p || 0)]);
        if (newCost !== null) await updateProductFull(product.id, data, newCost);
        else if (Object.keys(data).length) await updateMany([{ id: product.id, data }]);
        toast(`${name.trim()} enregistré`);
        onSaved?.(product);
        onClose();
      }
    } catch (err) {
      console.error(err);
      toast("Le produit n'est pas enregistré. Réessayez.", 'error');
    } finally { setBusy(''); }
  }

  function more() {
    if (product) { navigate(`/admin/produits/${product.id}`); return; }
    const long = isBarcode(code.trim());
    navigate('/admin/produits/nouveau', { state: { prefill: {
      name, barcode: long ? code.trim() : '', codes: !long && code.trim() ? [code.trim()] : [], basePriceSell: price.replace(',', '.'), basePriceCost: cost.replace(',', '.'), totalStock: quantity, mainImage: image,
      type: place.manuel ? 'manuel' : 'standard', categoryId: place.manuel ? '' : place.categoryId, subcategoryId: place.manuel ? '' : place.subcategoryId,
      manuelInfo: { level: place.level, grade: place.grade, subject: place.subject, edition: place.edition, year: '' },
    } } });
  }

  // A product still in a pack or a bag would leave a hole there.
  async function remove() {
    setBusy('delete');
    try {
      const inPacks = packs.filter(k => k.contents?.some(i => i.productId === product.id));
      const bags = (await getDocs(query(collection(db, 'bags'), where('status', '==', 'open')))).docs.map(d => d.data())
        .filter(b => b.lines?.some(l => l.quantity > (l.givenWhole || 0) + (l.givenSets || 0) && (l.productId === product.id || l.parts?.includes(product.id))));
      const inSets = products.filter(x => x.setParts?.includes(product.id));
      if (inPacks.length || bags.length || inSets.length) {
        window.alert(`On ne peut pas supprimer ce produit, il est utilisé dans :\n${[...inPacks.map(k => k.name), ...bags.map(b => `Sac ${bagCode(b.number)}`), ...inSets.map(x => x.name)].slice(0, 12).join('\n')}\n\nMettez l'autre produit à sa place d'abord.`);
      } else if (window.confirm(`Supprimer « ${product.name} » pour toujours ?${isCounted(product) && product.totalStock > 0 ? ` Il en reste ${product.totalStock} en stock.` : ''}`)) {
        await deleteProduct(product.id);
        toast('Produit supprimé');
        onClose();
        return;
      }
    } catch (err) { console.error(err); toast("Le produit n'est pas supprimé. Réessayez.", 'error'); }
    setBusy('');
  }

  const level = product && stockLevel(product);
  return (
    <Sheet title={product ? 'Modifier' : 'Nouveau produit'} onClose={onClose} wide>
      {message && <p role="status" className="bg-[#E3F1E7] text-[#1B6B3A] rounded-xl px-4 py-3 text-[16px] font-extrabold"><bdi>{message}</bdi></p>}
      <form ref={formRef} onSubmit={save} onKeyDown={onKeyDown} className="flex flex-col gap-4">
        <div className="flex gap-3">
          <label className="press relative w-[92px] h-[92px] shrink-0 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]">
            {image ? <Thumb src={image} className="w-full h-full" /> : <span className="flex flex-col items-center text-[14px] font-extrabold"><Camera size={26} />Photo</span>}
            {busy === 'image' && <span className="absolute inset-0 bg-white/80 grid place-items-center text-[14px] font-extrabold">Envoi...</span>}
            <input type="file" accept="image/*" onChange={pickImage} aria-label="Photo du produit" className="sr-only" />
          </label>
          <div className="flex-1 min-w-0 flex flex-col gap-1 justify-end">
            {product && productCodes(product).length > 0 && <p className="text-[15px] font-bold text-[#52617A] break-all">{productCodes(product).join(' · ')}</p>}
            <label className={labelCls}>{product ? 'Ajouter un code' : 'Code-barres ou code court'}
              <span className="flex items-center gap-2"><input data-step autoFocus={!product && !start.code} value={code} onChange={e => setCode(e.target.value)} placeholder={product ? '' : 'Scanner ou taper'} autoComplete="off" autoCapitalize="off" className={fieldCls} /><ScanButton onCode={setCode} /></span>
            </label>
          </div>
        </div>
        {taken && <div role="alert" className="bg-[#FBE3E1] rounded-xl pl-4 pr-2 py-2 flex items-center gap-3 text-[16px] font-extrabold text-[#8C1D18]"><span className="flex-1">Déjà le code de <bdi>{taken.name}</bdi></span><button type="button" onClick={() => onOpen(taken)} className="press h-11 px-4 rounded-xl bg-white text-[#14213D]">Ouvrir</button></div>}
        <label className={labelCls}>Nom<input data-step dir="auto" autoFocus={!!start.code} value={name} onChange={e => { setName(e.target.value); setSure(false); setMessage(''); }} autoComplete="off" className={fieldCls} /></label>
        {alike.length > 0 && (
          <div className="bg-[#FFF1C2] rounded-xl px-4 py-2 flex flex-col">
            <p className="text-[15px] font-extrabold py-1">{twin ? 'Ce nom existe déjà' : 'Ça ressemble à'}</p>
            {alike.map(({ product: a }) => <button type="button" key={a.id} onClick={() => onOpen(a)} className="press min-h-11 flex items-center justify-between gap-3 text-left text-[16px] font-bold"><bdi className="underline">{a.name}</bdi><span className="font-black tabular-nums shrink-0">{a.basePriceSell ? formatPrice(a.basePriceSell) : 'Sans prix'}</span></button>)}
          </div>
        )}
        <div className={`grid gap-3 ${isAdmin ? 'grid-cols-2' : ''} ${!product && isAdmin ? 'sm:grid-cols-3' : !product ? 'grid-cols-2' : ''}`}>
          {mixed ? <p className="text-[16px] font-bold self-end pb-3">Prix différent selon la couleur : ouvrez la fiche complète.</p>
            : <label className={labelCls}>Prix de vente (DH)<input data-step inputMode="decimal" value={price} onChange={e => setPrice(digits(e.target.value))} autoFocus={!!product && !product.basePriceSell} className={fieldCls} /></label>}
          {isAdmin && <label className={labelCls}>Prix d'achat (DH)<input data-step inputMode="decimal" value={cost} disabled={!!product && !costsLoaded} onChange={e => setCost(digits(e.target.value))} className={fieldCls} /></label>}
          {!product && <label className={labelCls}>Quantité en stock<input data-step inputMode="numeric" value={quantity} onChange={e => setQuantity(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Pas comptée" className={fieldCls} /></label>}
        </div>
        {isAdmin && p > 0 && c > 0 && <p className={`text-[16px] font-extrabold -mt-1 ${p < c ? 'text-[#B3261E]' : 'text-[#52617A]'}`}>{p < c ? `Vous perdez ${formatPrice(c - p)} par article` : `Bénéfice ${formatPrice(p - c)} (${Math.round((p - c) / p * 100)}%)`}</p>}
        {product && (
          <div className="flex items-center gap-3 bg-[#F3F6FB] rounded-xl px-4 py-2">
            <span className="flex-1 text-[16px] font-bold text-[#52617A]">Stock <b className="text-[19px] font-black tabular-nums" style={{ color: level.color }}>{isCounted(product) ? product.totalStock ?? 0 : '?'}</b> {level.label}</span>
            <Link to="/admin/comptage" state={{ productId: product.id }} className="press h-11 px-4 rounded-xl bg-white border border-[#C9D5E8] text-[16px] font-extrabold flex items-center">Compter</Link>
          </div>
        )}

        <div className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-[16px] font-extrabold leading-snug"><bdi>{placed ? shelfText(place) : 'Sans catégorie'}</bdi></div>
              {guess && placed && <div className="text-[14px] font-bold text-[#52617A]">{guess.from ? <>Proposé d'après <bdi>{guess.from}</bdi></> : "Proposé d'après le nom"}</div>}
            </div>
            <button type="button" onClick={() => setOpenShelf(o => !o)} aria-expanded={openShelf} className="press h-11 px-4 shrink-0 rounded-xl bg-white border border-[#C9D5E8] text-[16px] font-extrabold">{openShelf ? 'Fermer' : placed ? 'Changer' : 'Choisir'}</button>
          </div>
          {openShelf && <ShelfFields value={place} products={products} onChange={v => { setChosen(v); setTouched(true); }} />}
        </div>
        <label className="min-h-11 flex items-center gap-3 text-[16px] font-extrabold"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} className="w-6 h-6 accent-[#0D47A1]" /> Visible sur le site</label>

        <button disabled={!!busy || !!taken} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">
          {busy === 'save' ? 'Un instant...' : twin && sure ? 'Enregistrer quand même' : product ? 'Enregistrer' : `Ajouter${!p && name.trim() ? ' sans prix' : ''}`}
        </button>
      </form>
      <div className="flex flex-wrap gap-x-5">
        <button onClick={more} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1] underline">{product ? 'Fiche complète' : 'Plus de détails'}</button>
        {product && <button onClick={() => navigate('/admin/produits/nouveau', { state: { duplicateFrom: product } })} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1] underline">Copier</button>}
        {product && isAdmin && <button disabled={!!busy} onClick={remove} className="press min-h-11 text-[16px] font-extrabold text-[#B3261E] ml-auto">Supprimer</button>}
      </div>
      {product && <PriceHistory productId={product.id} />}
    </Sheet>
  );
}
