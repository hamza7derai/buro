import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, getDocs, query, where } from 'firebase/firestore';
import { Camera, ChevronRight } from 'lucide-react';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { usePacks } from '../../hooks/usePacks';
import { useProducts } from '../../hooks/useProducts';
import { bagCode } from '../../lib/bags';
import { formatPrice } from '../../lib/pricing';
import { guessProduct, hasNoShelf, newProduct, pricePlan, shelf as shelfData, similarNames, slugOf, toNumber } from '../../lib/productSmart';
import SeriesLinks from './SeriesLinks';
import { shrinkImage } from '../../lib/shrinkImage';
import { isCounted, stockLevel } from '../../lib/stock';
import FollowedPrice from './FollowedPrice';
import { hasPieces, insideOf, isMade } from '../../lib/compose';
import Inside from './Inside';
import { uploadProductImage } from '../../lib/uploadImage';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import ScanButton from '../ScanButton';
import Thumb from '../Thumb';
import { useToast } from '../Toast';
import PriceFields from './PriceFields';
import PriceHistory from './PriceHistory';
import SupplierPrices from '../purchases/SupplierPrices';
import ShelfFields from './ShelfFields';
import { NO_SHELF, shelfOfProduct, useShelfText } from '../../hooks/useShelfText';

const typedPrice = n => (n ? String(n).replace('.', ',') : '');
const isBarcode = c => /^\d{8,}$/.test(c);

// One sheet for both: a new product in a few seconds, and the quick changes of
// an old one. The full form keeps everything else.
export default function ProductSheet({ product, start = {}, stay = true, onClose, onOpen, onSaved }) {
  const { isAdmin } = useAuth();
  const { products, variantBarcodeIndex, findCode, getCost, getSupplierPrice, costsLoaded, createProducts, updateProductFull, savePrices, updateMany, deleteProduct } = useProducts();
  const { packs } = usePacks();
  const toast = useToast();
  const navigate = useNavigate();
  const shelfText = useShelfText();
  const idRef = useRef(product?.id || doc(collection(db, 'products')).id);

  const variants = useMemo(() => (product?.hasVariants ? variantBarcodeIndex.filter(v => v.productId === product.id) : []), [product, variantBarcodeIndex]);
  const mixed = new Set(variants.map(v => v.priceSell || 0)).size > 1;
  const costBefore = product && isAdmin ? getCost(product) : 0;

  const [name, setName] = useState(product?.name || start.name || '');
  const [code, setCode] = useState(product ? product.barcode || '' : isBarcode(start.code || '') ? start.code : '');
  const [short, setShort] = useState(product ? product.codes?.[0] || '' : isBarcode(start.code || '') ? '' : start.code || '');
  const [prices, setPrices] = useState(() => {
    const from = product && isAdmin ? getSupplierPrice(product) : {};
    return { price: typedPrice(product?.basePriceSell), list: typedPrice(from.listPrice), discount: typedPrice(from.discount), cost: typedPrice(costBefore) };
  });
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
  const others = [code, short].map(x => x.trim() && findCode(x.trim())?.product).filter(x => x && x.id !== product?.id);
  const taken = others[0] || null;
  const twin = alike.find(a => a.same)?.product;
  const p = product?.insidePrices ? product.basePriceSell : toNumber(prices.price);
  const c = toNumber(prices.cost);
  const problem = !name.trim() ? 'Écrivez le nom' : taken ? 'Ce code est déjà pris' : p !== null && p > 99999 ? 'Ce prix est trop grand' : product?.basePriceSell > 0 && !mixed && !p ? 'Mettez un prix' : '';

  // A scanner ends with Enter: it goes to the next field, and saves from the last.
  function onKeyDown(e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'file') return;
    const fields = [...formRef.current.querySelectorAll('input[data-step]')];
    const next = fields.find(x => e.target.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (next) { e.preventDefault(); next.focus(); next.select?.(); }
  }

  // A picture copied from another app or page can be pasted on the sheet.
  function onPaste(e) {
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); sendImage(file); }
  }

  function pickImage(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) sendImage(file);
  }

  async function sendImage(file) {
    setBusy('image');
    try { setImage(await uploadProductImage(idRef.current, await shrinkImage(file))); } catch (err) { console.error(err); toast("La photo n'est pas partie. Essayez en JPG ou PNG.", 'error'); }
    setBusy('');
  }

  async function save(e) {
    e?.preventDefault();
    if (busy || problem) { if (problem) toast(problem, 'error'); return; }
    if (twin && !sure) { setSure(true); toast('Ce nom existe déjà', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer un produit', 'error'); return; }
    setBusy('save');
    const id = idRef.current;
    const buy = { basePriceCost: c || 0, listPrice: toNumber(prices.list) || 0, discount: toNumber(prices.discount) || 0 };
    try {
      if (!product) {
        const q = quantity === '' ? null : parseInt(quantity, 10);
        const data = newProduct({ name, code, short, price: p, quantity: q, image, isVisible: visible, ...place });
        await createProducts([{ id, data, cost: isAdmin ? buy : null, counted: q !== null }]);
        onSaved?.({ id, ...data });
        if (!stay) { onClose(); return; }
        // Ready for the next one.
        setMessage(`${name.trim()} ajouté`);
        idRef.current = doc(collection(db, 'products')).id;
        setName(''); setCode(''); setShort(''); setPrices({ price: '', list: '', discount: '', cost: '' }); setQuantity(''); setImage(''); setChosen(null); setTouched(false); setOpenShelf(false); setSure(false);
        setTimeout(() => formRef.current?.querySelector('input[data-step]')?.focus(), 0);
      } else {
        const codes = [short.trim(), ...(product.codes || []).slice(1)].filter(Boolean);
        const data = {
          ...(name.trim() !== product.name && { name: name.trim(), slug: slugOf(name) }),
          ...(code.trim() !== (product.barcode || '') && { barcode: code.trim() }),
          ...(codes.join('\n') !== (product.codes || []).join('\n') && { codes }),
          ...(image !== (product.mainImage || '') && { mainImage: image }),
          ...(visible !== (product.isVisible !== false) && { isVisible: visible }),
          ...((touched || (hasNoShelf(product) && placed)) && shelfData({ ...place, year: product.manuelInfo?.year || '' })),
        };
        const was = isAdmin && getSupplierPrice(product);
        const newCost = isAdmin && costsLoaded && (buy.basePriceCost !== costBefore || buy.listPrice !== was.listPrice || buy.discount !== was.discount) ? buy : null;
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

  // The full form, open on one part. What was typed for a new product goes with it.
  function more(section) {
    if (product) { navigate(`/admin/produits/${product.id}`, { state: { section } }); return; }
    navigate('/admin/produits/nouveau', { state: { section, prefill: {
      name, barcode: code.trim(), codes: short.trim() ? [short.trim()] : [], basePriceSell: prices.price, basePriceCost: prices.cost, listPrice: prices.list, discount: prices.discount, totalStock: quantity, mainImage: image, isVisible: visible,
      type: place.manuel ? 'manuel' : 'standard', categoryId: place.manuel ? '' : place.categoryId, subcategoryId: place.manuel ? '' : place.subcategoryId, typeId: place.manuel ? '' : place.typeId || '',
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
      const inSets = products.filter(x => x.setParts?.includes(product.id) || x.madeOf?.some(m => m.ids.includes(product.id)));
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
  const lots = product?.bulkOffersEnabled !== false ? product?.bulkOffers || [] : [];
  return (
    <Sheet title={product ? 'Modifier' : 'Nouveau produit'} onClose={onClose} wide>
      {message && <p role="status" className="bg-[#E3F1E7] text-[#1B6B3A] rounded-xl px-4 py-3 text-[16px] font-extrabold"><bdi>{message}</bdi></p>}
      <form ref={formRef} onSubmit={save} onKeyDown={onKeyDown} onPaste={onPaste} className="flex flex-col gap-4">
        <div className="flex gap-3">
          <label className="press relative w-[92px] h-[92px] shrink-0 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]">
            {image ? <Thumb src={image} className="w-full h-full" /> : <span className="flex flex-col items-center text-[14px] font-extrabold"><Camera size={26} />Photo</span>}
            {busy === 'image' && <span className="absolute inset-0 bg-white/80 grid place-items-center text-[14px] font-extrabold">Envoi...</span>}
            <input type="file" accept="image/*" onChange={pickImage} aria-label="Photo du produit" className="sr-only" />
          </label>
          <label className={`${labelCls} flex-1 min-w-0 justify-end`}>Code-barres
            <span className="flex items-center gap-2"><input data-step autoFocus={!product && !start.code} value={code} onChange={e => setCode(e.target.value)} placeholder="Scanner" autoComplete="off" autoCapitalize="off" className={fieldCls} /><ScanButton onCode={setCode} /></span>
          </label>
        </div>
        <label className={labelCls}>Code court, à taper à la caisse
          <input value={short} onChange={e => setShort(e.target.value)} placeholder="Facultatif, ex. cca5" autoComplete="off" autoCapitalize="off" className={fieldCls} />
          {product?.codes?.length > 1 && <span className="break-all">Aussi : {product.codes.slice(1).join(', ')}</span>}
        </label>
        {taken && <div role="alert" className="bg-[#FBE3E1] rounded-xl pl-4 pr-2 py-2 flex items-center gap-3 text-[16px] font-extrabold text-[#8C1D18]"><span className="flex-1">Déjà le code de <bdi>{taken.name}</bdi></span><button type="button" onClick={() => onOpen(taken)} className="press h-11 px-4 rounded-xl bg-white text-[#14213D]">Ouvrir</button></div>}
        <label className={labelCls}>Nom<input data-step dir="auto" autoFocus={!!start.code} value={name} onChange={e => { setName(e.target.value); setSure(false); setMessage(''); }} autoComplete="off" className={fieldCls} /></label>
        {alike.length > 0 && (
          <div className="bg-[#FFF1C2] rounded-xl px-4 py-2 flex flex-col">
            <p className="text-[15px] font-extrabold py-1">{twin ? 'Ce nom existe déjà' : 'Ça ressemble à'}</p>
            {alike.map(({ product: a }) => <button type="button" key={a.id} onClick={() => onOpen(a)} className="press min-h-11 flex items-center justify-between gap-3 text-left text-[16px] font-bold"><bdi className="underline">{a.name}</bdi><span className="font-black tabular-nums shrink-0">{a.basePriceSell ? formatPrice(a.basePriceSell) : 'Sans prix'}</span></button>)}
          </div>
        )}
        {product?.insidePrices ? <FollowedPrice product={product} /> : <PriceFields value={prices} onChange={setPrices} admin={isAdmin && !isMade(product)} ready={!product || costsLoaded} mixed={mixed} autoFocus={!!product && !product.basePriceSell}>
          {!product && <label className={labelCls}>Quantité en stock<input data-step inputMode="numeric" value={quantity} onChange={e => setQuantity(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Pas comptée" className={fieldCls} /></label>}
        </PriceFields>}
        {isMade(product) && <Inside product={product} />}
        {product && !isMade(product) && (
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
      {product && <SeriesLinks product={product} onOpen={onOpen} />}
      {product && isAdmin && <SupplierPrices product={product} />}
      <section>
        <h3 className="text-[17px] font-black mb-1">Plus de détails</h3>
        {[
          ['gros', 'Vente en gros', lots.length ? lots.map(l => l.name || `${l.quantity} pièces`).join(', ') : 'Boîte, paquet de 10...'],
          ['pack', 'Pack', isMade(product) ? insideOf(product, new Map(products.map(x => [x.id, x]))).map(m => m.choices[0].name).join(', ') : hasPieces(product) ? `Toujours ensemble : ${product.pieces.map(x => x.name).join(', ')}` : product?.setParts?.length ? `${product.setParts.length} livres` : 'Non'],
          ['couleurs', 'Couleurs et tailles', variants.length ? variants.map(v => v.label).join(', ') : 'Aucune'],
          ['promo', 'Promotion et badge', [product?.promo?.enabled && `Promo ${formatPrice(product.promo.promoPrice)}`, { nouveau: 'Nouveau', vedette: 'Vedette' }[product?.badge], product?.isFeatured && "Page d'accueil"].filter(Boolean).join(', ') || 'Aucun'],
          ['marque', 'Marque et tags', [product?.brand, ...(product?.tags || [])].filter(Boolean).join(', ') || 'Aucun'],
          ['', 'Fiche complète', 'Photos, description, produits liés'],
        ].map(([key, title, value]) => (
          <button key={title} type="button" onClick={() => more(key)} className="press w-full min-h-14 py-2 flex items-center gap-3 text-left border-t border-[#E4EAF4]">
            <span className="flex-1 min-w-0"><span className="block text-[16px] font-extrabold">{title}</span><span className="block text-[14px] font-bold text-[#52617A] truncate"><bdi>{value}</bdi></span></span><ChevronRight size={20} className="shrink-0 text-[#52617A]" />
          </button>
        ))}
      </section>
      <div className="flex flex-wrap gap-x-5">
        {product && <button onClick={() => navigate('/admin/produits/nouveau', { state: { duplicateFrom: product } })} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1] underline">Copier</button>}
        {product && isAdmin && <button disabled={!!busy} onClick={remove} className="press min-h-11 text-[16px] font-extrabold text-[#B3261E] ml-auto">Supprimer</button>}
      </div>
      {product && <PriceHistory productId={product.id} />}
    </Sheet>
  );
}
