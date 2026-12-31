import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Dot from '../../components/Dot';
import { Check, Lock } from 'lucide-react';
import { doc, getDoc, onSnapshot, collection, query, orderBy, where, limit } from 'firebase/firestore';
import { db } from '../../firebase';
import { useCart } from '../../context/CartContext';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import { useShopTree } from '../../hooks/useShopTree';
import { bar, h1, h2, lineBtn, note, out, Picture, primary } from '../../components/store/ui';
import Sheet from '../../components/caisse/Sheet';
import { Skeleton } from '../../components/Skeleton';
import { formatPrice, getPrice } from '../../lib/pricing';
import { bagOffers, isLocked, packTotals, shortGrade, swapOptions, withPrices } from '../../lib/schoolLists';
import { linkTo, pathOf } from '../../lib/shop';

const cents = n => Math.round(n * 100) / 100;

function usePackDetail(slugOrId) {
  const [pack, setPack] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slugOrId) return;
    setLoading(true);
    setNotFound(false);
    setPack(null);
    setItems([]);

    let cancelled = false;
    let unsubItems = null;

    function subscribeToItems(packId) {
      if (unsubItems) unsubItems();
      const itemsQuery = query(collection(db, 'packs', packId, 'packItems'), orderBy('order'));
      unsubItems = onSnapshot(itemsQuery, snap => {
        setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    }

    const slugQuery = query(collection(db, 'packs'), where('slug', '==', slugOrId), limit(1));
    const unsubPack = onSnapshot(slugQuery, async snap => {
      if (cancelled) return;

      if (!snap.empty) {
        const found = snap.docs[0];
        setPack({ id: found.id, ...found.data() });
        setLoading(false);
        subscribeToItems(found.id);
        return;
      }

      // Fallback for legacy links built from the document id rather than the slug
      try {
        const idSnap = await getDoc(doc(db, 'packs', slugOrId));
        if (cancelled) return;
        if (idSnap.exists()) {
          setPack({ id: idSnap.id, ...idSnap.data() });
          setLoading(false);
          subscribeToItems(idSnap.id);
        } else {
          setPack(null);
          setNotFound(true);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setNotFound(true);
          setLoading(false);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubPack();
      if (unsubItems) unsubItems();
    };
  }, [slugOrId]);

  return { pack, items, loading, notFound };
}

const Price = ({ value, off }) => <span className={`text-[17px] font-black whitespace-nowrap ${off ? 'line-through' : ''}`}>{value > 0 ? formatPrice(value) : <span className="text-[14px] font-extrabold text-txt-2">En boutique</span>}</span>;
const Words = ({ item, off }) => <span className="flex-1 min-w-0"><span className={`block text-[17px] font-extrabold leading-snug ${off ? 'line-through' : ''}`}><bdi>{[item.name || item.listText, item.variantLabel].filter(Boolean).join(' ')}</bdi></span>{item.quantity > 1 && <span className="block text-[15px] font-semibold text-txt-2">{item.quantity} pièces</span>}</span>;

export default function PackDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { pack, items: stored, loading, notFound } = usePackDetail(slug);
  const { products, variantBarcodeIndex } = useProducts();
  const { tree } = useShopTree();
  const { addToCart } = useCart();
  const [out_, setOut] = useState({}); // item id → left out
  const [swaps, setSwaps] = useState({}); // item id → product id
  const [kid, setKid] = useState('');
  const [bagIn, setBagIn] = useState(false);
  const [swapping, setSwapping] = useState(null);

  const title = pack ? [shortGrade(pack.grade), pack.schoolName].filter(Boolean).join(', ') || pack.name : '';
  const heading = pack?.schoolId ? title : pack?.name || '';
  usePage(heading || 'Liste scolaire', { bar: !!pack });
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);

  // Prices of today, and the article the parent took in place of another.
  const items = useMemo(() => {
    const inList = new Set(stored.map(i => i.productId)); // not offered in place of another
    return withPrices(stored, products, variantBarcodeIndex).map(i => {
    const asked = byId.get(i.productId);
    const taken = byId.get(swaps[i.id]);
    const locked = isLocked(i, asked);
    return { ...i, locked, options: locked ? [] : swapOptions(asked, products, kid).filter(p => !inList.has(p.id)), ...(taken && !locked && { asked: [i.name, i.variantLabel].filter(Boolean).join(' '), productId: taken.id, variantId: null, variantLabel: '', name: taken.name, image: taken.mainImage || '', unitPrice: getPrice(taken).price }), image: (taken && !locked ? taken.mainImage : i.image || asked?.mainImage) || '', book: !!asked?.isManuel || i.category === 'Manuels scolaires' };
    });
  }, [stored, products, variantBarcodeIndex, byId, swaps, kid]);

  if (loading) return <div className="px-4 lg:px-0 pt-6 flex flex-col gap-4">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-[74px]" />)}</div>;
  if (notFound || !pack || pack.status === 'draft') {
    return <div className="px-4 py-16 flex flex-col items-center gap-5 text-center"><p className="text-[24px] font-black">Cette liste n'est pas en ligne</p><Link to="/packs" className={primary}>Voir les écoles</Link></div>;
  }

  const totals = packTotals(withPrices(stored, products, variantBarcodeIndex), pack);
  const ratio = totals.totalItemsPrice > 0 ? Math.min(1, totals.packPrice / totals.totalItemsPrice) : 1; // discount of the pack
  const kept = items.filter(i => i.locked || !out_[i.id]);
  const full = cents(kept.reduce((s, i) => s + (i.quantity || 1) * (i.unitPrice || 0), 0));
  const offers = bagOffers(pack, products, kid);
  const bag = offers[0];
  const withBag = bagIn && bag && !bag.hasVariants;
  const listPrice = cents(full * ratio);
  const total = listPrice + (withBag ? getPrice(bag).price : 0);
  const count = kept.length + (withBag ? 1 : 0);
  const books = items.filter(i => i.book);
  const supplies = items.filter(i => !i.book);
  const bagHome = bag && (([main, sub]) => { const c = tree.find(x => x.id === main || x.name === main); const s = c?.children.find(x => x.id === sub || x.name === sub); return c ? linkTo(c, s) : '/recherche?q=sac'; })(pathOf(bag));
  const swapItem = items.find(i => i.id === swapping);
  const askedProduct = swapItem && byId.get(stored.find(i => i.id === swapping)?.productId);

  function add() {
    if (!kept.length) return;
    const linked = kept.filter(i => i.productId);
    const typed = kept.filter(i => !i.productId);
    addToCart(
      { id: pack.id, slug: pack.slug, name: pack.schoolId ? `Liste ${heading}` : pack.name, mainImage: pack.mainImage }, null, 1, listPrice,
      linked.map(i => ({ productId: i.productId, variantId: i.variantId || null, quantity: i.quantity || 1, unitPrice: i.unitPrice || 0, name: [i.name, i.variantLabel].filter(Boolean).join(' '), ...(i.asked && { asked: i.asked }) })),
      typed.reduce((s, i) => s + (i.quantity || 1) * (i.unitPrice || 0), 0),
      { kid, ratio, lines: kept.length, typedLines: typed.map(i => ({ name: i.name || i.listText, quantity: i.quantity || 1, unitPrice: i.unitPrice || 0 })), leftOut: items.filter(i => !i.locked && out_[i.id]).map(i => i.name || i.listText) },
    );
    if (withBag) addToCart(bag);
    navigate('/panier');
  }

  const row = item => {
    const off = !item.locked && !!out_[item.id];
    const picture = <Picture src={item.image} book={item.book} className={`w-[52px] h-[58px] ${off ? 'opacity-50' : ''}`} />;
    const price = <Price value={(item.quantity || 1) * (item.unitPrice || 0)} off={off} />;
    return item.locked
      ? <li key={item.id} className="min-h-[78px] py-2.5 border-t border-bord flex items-center gap-3"><span className="w-[30px] shrink-0 grid place-items-center text-txt-2" title="Obligatoire"><Lock size={22} /><span className="sr-only">Obligatoire</span></span>{picture}<Words item={item} />{price}</li>
      : (
        <li key={item.id} className="border-t border-bord flex items-center gap-2">
          <button aria-pressed={!off} onClick={() => setOut(o => ({ ...o, [item.id]: !off }))} className="flex-1 min-w-0 min-h-[82px] py-2.5 flex items-center gap-3 text-left">
            <span className={`w-[30px] h-[30px] shrink-0 rounded-[9px] border-2 grid place-items-center text-white ${off ? 'border-[#8A9BB5]' : 'bg-[#0D47A1] border-[#0D47A1]'}`}>{!off && <Check size={20} strokeWidth={3.5} />}</span>
            {picture}<Words item={item} off={off} />
          </button>
          <span className="shrink-0 flex flex-col items-end">{price}{item.options.length > 0 && !off && <button onClick={() => setSwapping(item.id)} aria-label={`Changer ${item.name}`} className="h-11 pl-2.5 text-[16px] font-extrabold text-blue underline underline-offset-4">Changer</button>}</span>
        </li>
      );
  };
  const totalLine = <><span className="text-[16px] font-bold text-txt-2">{count} article{count > 1 ? 's' : ''}</span><span aria-live="polite" className="text-[28px] lg:text-[38px] font-black leading-tight tracking-tight whitespace-nowrap">{ratio < 1 && listPrice < full && <s className="mr-2 text-[17px] font-bold text-txt-2">{formatPrice(full + total - listPrice)}</s>}{formatPrice(total)}</span></>;

  return (
    <>
      <div className="px-4 lg:px-0 pt-4 lg:pt-8 pb-5 lg:pb-0">
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-6"><h1 className={h1}><bdi>{heading}</bdi><Dot /></h1></div>
        {items.some(i => !i.locked) && <p className="lg:mt-1.5 text-[17px] lg:text-[18px] font-bold">Décochez les fournitures que vous avez déjà.</p>}
        {pack.listImage && <a href={pack.listImage} {...out} className="min-h-11 inline-flex items-center text-[16px] font-extrabold text-blue underline underline-offset-4">Voir la feuille de l'école</a>}
        <div className="mt-4 lg:mt-6 grid lg:grid-cols-[1fr_320px] gap-7 lg:gap-11 items-start">
          <div className="min-w-0 grid xl:grid-cols-2 gap-7 xl:gap-9 items-start">
            {books.length > 0 && <section><h2 className={`${h2} mb-2`}>Livres</h2><ul>{books.map(row)}</ul><p className={`${note} mt-2`}>On couvre les livres gratuitement au magasin, après le paiement.</p></section>}
            {supplies.length > 0 && (
              <section>
                <h2 className={`${h2} mb-2`}>Fournitures</h2>
                <div className="pb-3.5"><p className="mb-2 text-[16px] font-bold text-txt-2">C'est pour</p><div role="group" aria-label="C'est pour" className="flex gap-2.5">{[['fille', 'Une fille'], ['garcon', 'Un garçon']].map(([k, l]) => <button key={k} aria-pressed={kid === k} onClick={() => setKid(kid === k ? '' : k)} className={`press flex-1 h-[50px] rounded-[15px] border-2 text-[17px] font-extrabold ${kid === k ? 'bg-[#14213D] border-[#14213D] text-white' : 'border-[#C9D5E8]'}`}>{l}</button>)}</div></div>
                <ul>{supplies.map(row)}</ul>
              </section>
            )}
          </div>
          <div className="flex flex-col gap-5 lg:sticky lg:top-24">
            <aside className="hidden lg:flex flex-col gap-3 bg-blue-light rounded-[22px] p-6">{totalLine}<button disabled={!kept.length} onClick={add} className={`${primary} mt-1`}>Ajouter au panier</button></aside>
            {bag && (
              <section className="rounded-[22px] border-2 border-[#FFC107] p-[18px] flex flex-col gap-3.5">
                <h2 className={h2}>Et un cartable ?</h2>
                <Link to={`/produit/${bag.path || bag.slug || bag.id}`} className="flex items-center gap-3.5"><Picture src={bag.mainImage} className="w-[104px] h-[104px]" /><span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-snug"><bdi>{bag.name}</bdi></span>{getPrice(bag).oldPrice > 0 && <s className="block mt-1 text-[15px] font-semibold text-txt-2">{formatPrice(getPrice(bag).oldPrice)}</s>}<span className="block text-[23px] font-black leading-tight">{formatPrice(getPrice(bag).price || bag.variantMinPrice)}</span></span></Link>
                <div className="flex flex-wrap gap-2.5">
                  {bag.hasVariants ? <Link to={`/produit/${bag.path || bag.slug || bag.id}`} className={`${primary} !min-h-[50px] !text-[17px] flex-1 basis-[120px]`}>Choisir</Link>
                    : <button aria-pressed={bagIn} onClick={() => setBagIn(b => !b)} className={`${primary} !min-h-[50px] !text-[17px] flex-1 basis-[120px] ${bagIn ? '!bg-success !text-white' : ''}`}>{bagIn ? <><Check size={21} strokeWidth={3} /> Ajouté</> : 'Ajouter'}</button>}
                  {offers.length > 1 && <Link to={bagHome} className={`${lineBtn} flex-1 basis-[132px] !px-2 whitespace-nowrap`}>Voir les autres</Link>}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
      <div className={`${bar} lg:hidden flex flex-col gap-2.5`}><div className="flex items-end justify-between gap-3">{totalLine}</div><button disabled={!kept.length} onClick={add} className={primary}>Ajouter au panier</button></div>

      {swapItem && (
        <Sheet title="Choisir un autre article" onClose={() => setSwapping(null)}>
          {swapItem.listText && <p className="-mt-2 text-[16px] font-bold text-txt-2">Demandé par l'école : <bdi>{swapItem.listText}</bdi></p>}
          {[askedProduct, ...swapItem.options].filter(Boolean).map(p => {
            const on = swapItem.productId === p.id;
            return (
              <button key={p.id} aria-pressed={on} onClick={() => { setSwaps(s => ({ ...s, [swapping]: p.id === askedProduct.id ? undefined : p.id })); setSwapping(null); }} className={`press w-full min-h-[104px] p-2.5 pr-4 rounded-[18px] border-2 flex items-center gap-3.5 text-left ${on ? 'border-blue bg-blue-light' : 'border-[#C9D5E8]'}`}>
                <Picture src={p.mainImage} className="w-20 h-20" />
                <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-snug"><bdi>{p.name}</bdi></span>
                <span className="text-right shrink-0"><Price value={(swapItem.quantity || 1) * getPrice(p).price} />{swapItem.quantity > 1 && <span className="block text-[14px] font-bold text-txt-2">les {swapItem.quantity}</span>}</span>
              </button>
            );
          })}
        </Sheet>
      )}
    </>
  );
}
