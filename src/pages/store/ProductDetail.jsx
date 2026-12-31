import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, ChevronRight, Heart, Package } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useCategories } from '../../hooks/useCategories';
import { useDelivery } from '../../hooks/useDelivery';
import { usePage } from '../../hooks/usePage';
import { useProduct } from '../../hooks/useProduct';
import { useProducts } from '../../hooks/useProducts';
import { useRecentlyViewed } from '../../hooks/useRecentlyViewed';
import CachedImage from '../../components/CachedImage';
import ProductGrid from '../../components/store/ProductGrid';
import { bar, blueBtn, h2, lineBtn, out, primary, Stepper } from '../../components/store/ui';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { genreLabel } from '../../lib/bookMeta';
import { buildWhatsAppLink } from '../../lib/contact';
import { formatPrice, getPrice } from '../../lib/pricing';
import { insideOf, isMade } from '../../lib/compose';
import { shortGrade } from '../../lib/schoolLists';
import { hasPrice, isSoldOut, linkTo, pathOf, readName, sortForShop } from '../../lib/shop';
import { isRomans, readRoman, romansShelf } from '../../lib/romans';
import { useShopTree } from '../../hooks/useShopTree';
import { useStories } from '../../hooks/useStories';
import { ageText, agesOf } from '../../lib/stories';
import Cover from '../../components/store/Cover';
import { RomanNear, RomanSeries } from '../../components/store/RomanMore';
import { readCoran } from '../../lib/coran';
import { allSeries, seriesWith } from '../../lib/series';
import { variantStock } from '../../lib/stock';

const four = 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-6 lg:gap-x-4';

function Product({ product, variants }) {
  const toast = useToast();
  const { products } = useProducts();
  const { categories, subCategoriesOf } = useCategories();
  const { addToCart } = useCart();
  const { cities } = useDelivery();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [options, setOptions] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [image, setImage] = useState(0);
  const [picked, setPicked] = useState(null);
  const [added, setAdded] = useState(false);

  const types = product.variantTypes || [];
  const variant = product.hasVariants ? variants.find(v => types.every(t => v.options?.[t] === options[t])) : null;
  const mustChoose = product.hasVariants && !variant;
  // Is something left with this option, given the others already chosen?
  const left = (type, opt) => variants.some(v => v.options?.[type] === opt && types.every(t => t === type || !options[t] || v.options?.[t] === options[t]) && v.isActive !== false && variantStock(product, v) > 0);

  const [mainKey, subKey, typeKey] = pathOf(product);
  const at = (list, key) => (key ? list.find(c => c.id === key || c.name === key) : null) || null;
  const main = at(categories.filter(c => !c.parentId), mainKey);
  const sub = main && at(subCategoriesOf(main.id), subKey);
  const type = sub && at(subCategoriesOf(sub.id), typeKey);
  const crumbs = product.isManuel ? [['/manuels', 'Manuels scolaires']] : [main && [linkTo(main), main.name], sub && [linkTo(main, sub), sub.name], type && [linkTo(main, sub, type), type.name]].filter(Boolean);
  usePage(crumbs.at(-1)?.[1] || 'Article', { bar: true, tab: product.name });

  const { tree } = useShopTree();
  const novel = isRomans(sub);
  const story = product.story;
  const { list: collections } = useStories();
  const series = story && collections.find(s => s.id === story.series && s.isVisible !== false);
  const roman = useMemo(() => (novel ? readRoman(product) : null), [novel, product]);
  const romans = useMemo(() => romansShelf(tree)?.books || [], [tree]);

  const { price, oldPrice } = getPrice(product, variant);
  const priced = price > 0 || (mustChoose && product.variantMinPrice > 0);
  const stock = product.hasVariants ? (variant ? variantStock(product, variant) : variants.some(v => variantStock(product, v) > 0) ? 1 : variants.length ? 0 : product.totalStock ?? 0) : product.totalStock ?? 0;
  const canBuy = hasPrice(product) && priced && stock > 0; // without a price, 0 DH would be taken for a gift
  const from = mustChoose && product.variantMinPrice > 0 && (!(price > 0) || product.variantPricesVary);
  const { format, ruling } = readName(product);
  // Only the boxes we can really fill, with the color chosen.
  const lots = product.bulkOffersEnabled !== false ? (product.bulkOffers || []).filter(l => l.price > 0 && l.quantity > 1 && l.quantity <= (variant ? stock : product.totalStock ?? 0)) : [];
  const lot = lots.includes(picked) ? picked : null;
  const images = useMemo(() => [...new Set([lot?.image, variant?.image, product.mainImage, ...(product.gallery || [])].filter(Boolean))], [lot, variant, product]);
  const total = lot ? lot.price * quantity : price * quantity;
  const max = mustChoose ? 99 : Math.max(1, lot ? Math.floor(stock / lot.quantity) : stock);
  const pick = ids => (ids || []).map(id => products.find(p => p.id === id)).filter(p => p && p.isVisible !== false);
  const inside = useMemo(() => insideOf(product, new Map(products.map(p => [p.id, p]))), [product, products]);
  const with_ = pick(product.frequentlyBoughtWith);
  const related = pick(product.relatedProductIds);
  const near = useMemo(() => {
    if (product.isManuel) return sortForShop(products.filter(p => p.isManuel && p.id !== product.id && p.isVisible !== false && p.manuelInfo?.grade && shortGrade(p.manuelInfo.grade) === shortGrade(product.manuelInfo?.grade))).slice(0, 5);
    const key = pathOf(product).filter(Boolean).join();
    return key ? sortForShop(products.filter(p => !p.isManuel && p.id !== product.id && p.isVisible !== false && !isSoldOut(p) && pathOf(p).filter(Boolean).join() === key)).slice(0, 5) : [];
  }, [products, product]);
  // The other classes. Two books for the same class: their whole names tell them apart.
  const books = useMemo(() => {
    const s = product.isManuel && seriesWith(allSeries(products.filter(p => p.isVisible !== false)), product);
    if (!s || s.books.length < 2) return null;
    return s.books.map(b => ({ ...b, grade: s.books.filter(x => x.grade === b.grade).length > 1 ? '' : b.grade }));
  }, [products, product]);
  const fifth = i => (i > 3 ? 'max-lg:!hidden' : '');
  const fav = isFavorite(product.id);

  function add() {
    if (mustChoose) { toast(`À choisir : ${types.filter(t => !options[t]).map(t => t.toLowerCase()).join(' et ') || 'un modèle'}`, 'error'); document.getElementById('choix')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (lot) addToCart(product, variant, lot.quantity * quantity, lot.price / lot.quantity, null, null, { lot: { name: lot.name || `Lot de ${lot.quantity}`, quantity: lot.quantity, image: lot.image || '' } });
    else addToCart(product, variant, quantity);
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  }
  const buy = canBuy
    ? <><Stepper value={Math.min(quantity, max)} onChange={setQuantity} max={max} /><button onClick={add} className={`${primary} flex-1 min-w-0 !px-2 max-[350px]:!text-[15px] ${added ? '!bg-success !text-white' : ''}`}>{added ? <><Check size={22} strokeWidth={3} /> Ajouté</> : <span>Ajouter{!mustChoose && <span className="whitespace-nowrap"> {formatPrice(total)}</span>}</span>}</button></>
    : <a href={buildWhatsAppLink(`Bonjour, ${roman ? 'je voudrais commander ce roman' : 'cet article est-il disponible'} : ${product.name}${roman ? '' : ' ?'}`)} {...out} className={`${blueBtn} flex-1 !min-h-[56px]`}>Demander sur WhatsApp</a>;

  return (
    <>
      <div className="px-4 lg:px-0 pt-4 lg:pt-6 pb-6 lg:pb-0 flex flex-col gap-9 lg:gap-14">
        <div className="grid lg:grid-cols-[minmax(0,520px)_1fr] gap-6 lg:gap-16 items-start">
          <div>
            <div className="relative aspect-square rounded-[22px] lg:rounded-[26px] border border-bord overflow-hidden bg-white">
              {images.length ? <CachedImage src={images[image] || images[0]} alt={product.name} className="w-full h-full object-contain" /> : roman || story ? <Cover book={roman || { p: product, title: story.title, author: series?.name || '' }} large className="w-full h-full !rounded-none" /> : <span className="w-full h-full grid place-items-center text-txt-3"><Package size={64} strokeWidth={1.5} /></span>}
              {oldPrice > 0 && <span className="absolute top-3 left-3 px-3 py-1.5 rounded-[10px] bg-[#C62828] text-white text-[19px] font-black leading-none">-{Math.round((1 - price / oldPrice) * 100)}%</span>}
              <button onClick={() => toast(toggleFavorite(product.id) ? 'Ajouté aux favoris' : 'Retiré des favoris', 'info')} aria-pressed={fav} aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'} className="press absolute top-1.5 right-1.5 w-[50px] h-[50px] rounded-full bg-white grid place-items-center text-txt-2"><Heart size={25} className={fav ? 'fill-[#C62828] text-[#C62828]' : ''} /></button>
            </div>
            {images.length > 1 && <div className="mt-3 flex gap-2.5 overflow-x-auto scrollbar-hide">{images.map((src, i) => <button key={src} onClick={() => setImage(i)} aria-pressed={i === image} aria-label={`Photo ${i + 1}`} className={`w-[66px] h-[66px] shrink-0 rounded-2xl overflow-hidden border-2 bg-white ${i === image ? 'border-blue' : 'border-bord'}`}><CachedImage src={src} alt="" className="w-full h-full object-contain" /></button>)}</div>}
          </div>

          <div className="min-w-0 flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              {crumbs.length > 0 && <nav aria-label="Rayon" className="hidden lg:flex flex-wrap items-center gap-1 text-[16px] font-extrabold text-blue">{crumbs.map(([to, name], i) => <span key={to} className="flex items-center gap-1">{i > 0 && <ChevronRight size={17} className="text-txt-3" />}<Link to={to} className="min-h-11 flex items-center hover:underline">{name}</Link></span>)}</nav>}
              <h2 className="text-[25px] lg:text-[38px] font-black leading-[1.15] tracking-tight" dir="auto">{product.name}</h2>
              {/* On the same side as the title: right for an Arabic one. */}
              {roman ? roman.author && <div dir={/^[^A-Za-zÀ-ÿ]*[\u0600-\u06FF]/.test(product.name) ? 'rtl' : 'ltr'} className="flex"><Link to={`/romans?auteur=${encodeURIComponent(roman.author)}`} className="min-h-11 flex items-center text-[18px] font-extrabold text-blue"><bdi>{roman.author}</bdi></Link></div> : product.isBook && product.bookInfo?.author && <p className="text-[17px] font-bold text-txt-2" dir="auto">{product.bookInfo.author}</p>}
              {product.isManuel && <p className="text-[17px] font-bold text-txt-2"><bdi>{[product.manuelInfo?.grade, product.manuelInfo?.subject, product.manuelInfo?.edition, product.manuelInfo?.year].filter(Boolean).join(', ')}</bdi></p>}
              {!product.isManuel && !product.isBook && !/porte|support/i.test(product.name) && readCoran(product) && <p className="text-[18px] font-extrabold text-txt-2">{[readCoran(product).title, ...readCoran(product).facts].join(', ')}</p>}
              {roman && <div className="flex flex-wrap gap-2">{[...roman.genres, roman.lang, roman.series && roman.part > 0 && `Partie ${roman.part}`].filter(Boolean).map(x => <span key={x} className="px-3 py-1.5 rounded-[10px] bg-blue-light text-[15px] font-extrabold">{x}</span>)}</div>}
              {story && <div className="flex flex-wrap gap-2">{[ageText(agesOf(series)), product.bookInfo?.language].filter(Boolean).map(x => <span key={x} className="px-3 py-1.5 rounded-[10px] bg-blue-light text-[15px] font-extrabold">{x}</span>)}</div>}
              {(format || ruling) && <div className="flex flex-wrap gap-2">{format && <span className="px-2.5 py-1 rounded-lg bg-[#0D47A1] text-white text-[15px] font-black">{format}</span>}{ruling && <span className="px-2.5 py-1 rounded-lg bg-blue-light text-blue text-[15px] font-extrabold">{ruling}</span>}</div>}
              <p className="text-[32px] lg:text-[38px] font-black leading-tight">{priced ? <>{from && <span className="text-[18px] font-bold text-txt-2">À partir de </span>}{formatPrice(from ? product.variantMinPrice : price)}{oldPrice > 0 && !from && <s className="ml-3 text-[20px] font-bold text-txt-2">{formatPrice(oldPrice)}</s>}</> : <span className="text-[24px]">{roman ? 'Prix sur demande' : 'Prix en boutique'}</span>}</p>
              <p className={`flex items-center gap-2 text-[16px] font-extrabold ${stock > 0 ? 'text-success' : roman ? 'text-[#8A5A00]' : 'text-danger'}`}>{stock > 0 ? <><Check size={20} strokeWidth={3} /> En stock, livraison {cities ? 'partout au Maroc' : 'à Marrakech'}</> : variant ? 'Ce modèle est épuisé' : roman ? 'Sur commande : on vous dit le délai sur WhatsApp' : 'Épuisé pour le moment'}</p>
            </div>

            {types.length > 0 && <div id="choix" className="flex flex-col gap-5">{types.map(t => {
              const color = /coul/i.test(t);
              return (
                <div key={t}>
                  <p className="text-[17px] font-bold">{t} : <b className="font-black">{options[t] || 'à choisir'}</b></p>
                  <div role="group" aria-label={t} className="mt-2.5 flex flex-wrap gap-2.5">{(product.variantOptions?.[t] || []).map(o => {
                    const on = options[t] === o;
                    const gone = variants.length > 0 && !left(t, o);
                    const hex = color && product.variantOptionColors?.[o];
                    const choose = () => { setOptions(s => ({ ...s, [t]: o })); setImage(0); setQuantity(1); };
                    return hex
                      ? <button key={o} onClick={choose} aria-pressed={on} aria-label={gone ? `${o}, épuisé` : o} title={o} className={`press relative w-[54px] h-[54px] p-[5px] rounded-full border-[3px] ${on ? 'border-blue' : 'border-[#C9D5E8]'} ${gone ? 'opacity-35' : ''}`}><span className="block w-full h-full rounded-full border border-black/10" style={{ backgroundColor: hex }} /></button>
                      : <button key={o} onClick={choose} aria-pressed={on} className={`press min-h-[50px] px-4 rounded-[15px] border-2 text-[17px] font-extrabold ${on ? 'border-blue bg-blue-light' : 'border-[#C9D5E8]'} ${gone ? 'opacity-45 line-through' : ''}`}>{o}</button>;
                  })}</div>
                </div>
              );
            })}</div>}

            {canBuy && lots.length > 0 && <div role="group" aria-label="Vente en gros" className="flex flex-col gap-2.5">{lots.map((l, i) => {
              const on = lot === l;
              const alone = (from ? product.variantMinPrice : price) * l.quantity; // the same pieces bought one by one
              const less = alone > l.price ? Math.round((1 - l.price / alone) * 100) : 0;
              return (
                <button key={i} onClick={() => { setPicked(on ? null : l); setQuantity(1); setImage(0); }} aria-pressed={on} className={`press w-full min-h-[104px] p-2.5 pr-4 rounded-[20px] border-[2.5px] flex items-center gap-3.5 text-left ${on ? 'border-blue bg-blue-light' : 'border-[#C9D5E8]'}`}>
                  <span className="relative w-[84px] h-[84px] shrink-0 rounded-[14px] bg-white border border-bord overflow-hidden grid place-items-center text-txt-3">{l.image ? <CachedImage src={l.image} alt="" className="w-full h-full object-contain" /> : <Package size={34} strokeWidth={1.6} />}{less > 0 && <span className="absolute top-0 left-0 px-1.5 py-1 rounded-br-lg bg-[#C62828] text-white text-[15px] font-black leading-none">-{less}%</span>}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[18px] font-black leading-tight"><bdi>{l.name || `Lot de ${l.quantity}`}</bdi></span>
                    <span className="block text-[15px] font-semibold text-txt-2">{l.quantity} pièces, {formatPrice(l.price / l.quantity)} la pièce</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1"><b className="text-[21px] font-black whitespace-nowrap">{formatPrice(l.price)}</b>{less > 0 && <s className="text-[15px] font-bold text-txt-2 whitespace-nowrap">{formatPrice(alone)}</s>}</span>
                  </span>
                </button>
              );
            })}</div>}

            <div className="hidden lg:flex gap-3">{buy}</div>

            {inside.length > 0 && <section><h2 className={`${h2} mb-1`}>Dans ce pack</h2><ul>{inside.map(m => { const p = m.choices[0]; const text = <bdi>{m.quantity > 1 ? `${m.quantity} × ` : ''}{p.name}</bdi>; return <li key={p.id} className="border-t border-bord text-[17px] font-extrabold">{m.choices.length < 2 && p.isVisible !== false ? <Link to={`/produit/${p.path}`} className="min-h-[52px] flex items-center justify-between gap-3">{text}<ChevronRight size={19} className="shrink-0 text-txt-3" /></Link> : <span className="min-h-[52px] flex items-center">{text}</span>}</li>; })}</ul></section>}
            {series && <Link to={`/histoires/${series.id}`} className={`${lineBtn} self-start max-lg:w-full`}>Voir toute la collection</Link>}
            {books && <section><h2 className={`${h2} mb-3`}>La même série</h2><div className="flex flex-wrap gap-2.5">{books.map(({ p, grade }) => { const one = p.id === product.id; const label = <bdi>{shortGrade(grade) || p.name}</bdi>; const cls = `press min-h-[50px] px-4 py-1.5 rounded-[15px] border-2 text-[17px] font-extrabold flex flex-col justify-center ${one ? 'border-blue bg-blue-light' : 'border-[#C9D5E8]'}`; return one ? <span key={p.id} aria-current="page" className={cls}>{label}</span> : <Link key={p.id} to={`/produit/${p.path || p.slug || p.id}`} aria-label={p.name} className={cls}>{label}</Link>; })}</div></section>}
            {roman?.pick && <p className="bg-[#FFF1C2] rounded-2xl px-4 py-3.5 text-[17px] font-bold leading-snug"><b className="block text-[15px] font-black">Notre coup de cœur</b><span dir="auto" className="block">{roman.pick}</span></p>}
            {roman && <RomanSeries book={roman} books={romans} />}
            {(product.description || product.shortDescription) && <section><h2 className={h2}>Description</h2><p className="mt-2 max-w-[62ch] text-[17px] font-semibold leading-relaxed text-txt-2 whitespace-pre-line" dir="auto">{product.description || product.shortDescription}</p></section>}
            {product.isBook && product.bookInfo && (() => {
              const b = product.bookInfo;
              const rows = [['Éditeur', b.publisher], !roman && ['Genre', b.genres?.length ? b.genres.join(', ') : b.genre && genreLabel(b.genre, true)], !roman && ['Langue', b.language], ['Pages', b.pages], ['ISBN', b.isbn]].filter(r => r && r[1]);
              return rows.length > 0 && <section><h2 className={`${h2} mb-1`}>Le livre</h2><dl>{rows.map(([k, v]) => <div key={k} className="py-2.5 border-t border-bord flex justify-between gap-4 text-[16px]"><dt className="font-semibold text-txt-2">{k}</dt><dd className="font-extrabold text-right" dir="auto">{v}</dd></div>)}</dl></section>;
            })()}
          </div>
        </div>

        {with_.length > 0 && <section><h2 className="mb-4 text-[22px] lg:text-[28px] font-black">Souvent achetés avec</h2><ProductGrid products={with_.slice(0, 5)} className={four} cardClass={fifth} /></section>}
        {related.length > 0 ? <section><h2 className="mb-4 text-[22px] lg:text-[28px] font-black">À voir aussi</h2><ProductGrid products={related.slice(0, 5)} className={four} cardClass={fifth} /></section>
          : roman ? <RomanNear book={roman} books={romans} /> : near.length > 0 && <section><h2 className="mb-4 text-[22px] lg:text-[28px] font-black">{product.isManuel ? 'Pour la même classe' : 'Dans le même rayon'}</h2><ProductGrid products={near} className={four} cardClass={fifth} /></section>}
      </div>
      <div className={`${bar} lg:hidden flex gap-2.5`}>{buy}</div>
    </>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const { product, variants, loading, notFound } = useProduct(slug);
  const { addRecentlyViewed } = useRecentlyViewed();
  // The stock of a pack comes from its articles: only the full list knows it.
  const { products } = useProducts();
  const full = isMade(product) ? products.find(p => p.id === product.id) || product : product;
  useEffect(() => { if (product?.id) addRecentlyViewed(product.id); }, [product?.id, addRecentlyViewed]);
  if (loading) return <div className="px-4 lg:px-0 pt-4 lg:pt-6 grid lg:grid-cols-[520px_1fr] gap-6 lg:gap-16"><Skeleton className="aspect-square !rounded-[22px]" /><div className="flex flex-col gap-4"><Skeleton className="h-10 w-4/5" /><Skeleton className="h-10 w-1/3" /><Skeleton className="h-14" /></div></div>;
  if (notFound || !product) return <div className="px-4 py-16 flex flex-col items-center gap-5 text-center"><p className="text-[24px] font-black">Cet article n'existe plus</p><Link to="/categories" className={primary}>Voir les catégories</Link></div>;
  return <Product key={product.id} product={full} variants={variants} />;
}
