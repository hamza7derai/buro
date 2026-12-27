import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, Plus, Check, Package } from 'lucide-react';
import CachedImage from '../CachedImage';
import Cover from './Cover';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useToast } from '../Toast';
import { getPrice, formatPrice, isPromoActive } from '../../lib/pricing';
import { hasPrice, isSoldOut, readName } from '../../lib/shop';

const BADGE_TEXT = { nouveau: 'Nouveau', vedette: 'Vedette' };

export default function ProductCard({ product, className = '', style }) {
  const { addToCart } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();
  const toast = useToast();
  const navigate = useNavigate();
  const fav = isFavorite(product.id);
  const [heartPop, setHeartPop] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [addFlash, setAddFlash] = useState(false);
  const addedTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  useEffect(() => () => {
    clearTimeout(addedTimerRef.current);
    clearTimeout(flashTimerRef.current);
  }, []);
  const { price, oldPrice } = getPrice(product);
  const soldOut = isSoldOut(product);
  const priced = hasPrice(product);
  const { title, format, ruling } = readName(product);
  const href = `/produit/${product.path || product.slug || product.id}`;

  const hasSizeVariants = product.variantTypes?.some(t => /taille|size/i.test(t));
  const showStartingFrom = !!product.hasVariants && product.variantMinPrice > 0 && (!(price > 0) || (!!product.variantPricesVary && !!hasSizeVariants));
  const displayPrice = showStartingFrom ? product.variantMinPrice : price;

  const promoActive = isPromoActive(product.promo);
  const discountPct = promoActive && product.promo?.promoPrice && product.basePriceSell
    ? Math.round((1 - product.promo.promoPrice / product.basePriceSell) * 100)
    : 0;

  const colorType = product.variantTypes?.find(t => /coul/i.test(t));
  const colorHexes = colorType
    ? (product.variantOptions?.[colorType] || [])
        .map(opt => product.variantOptionColors?.[opt])
        .filter(Boolean)
    : [];

  function handleFavorite(e) {
    e.preventDefault();
    const nowFav = toggleFavorite(product.id);
    toast(nowFav ? 'Ajouté aux favoris' : 'Retiré des favoris', 'info');
    setHeartPop(true);
    setTimeout(() => setHeartPop(false), 200);
  }

  function handleAddToCart() {
    // The client still has to choose the color or the size.
    if (product.hasVariants) { navigate(href); return; }
    addToCart(product, null, 1);
    clearTimeout(addedTimerRef.current);
    clearTimeout(flashTimerRef.current);
    setJustAdded(true);
    setAddFlash(true);
    flashTimerRef.current = setTimeout(() => setAddFlash(false), 300);
    addedTimerRef.current = setTimeout(() => setJustAdded(false), 500);
  }

  return (
    <article className={`relative min-w-0 flex flex-col ${className}`} style={style}>
      <Link to={href} title={product.name} className="group flex flex-col">
        <span className="relative block aspect-square bg-white border border-bord rounded-[18px] overflow-hidden transition-colors group-hover:border-[#9DB6DC]">
          {product.mainImage
            ? <CachedImage src={product.mainImage} alt="" className={`w-full h-full object-contain ${soldOut ? '!opacity-45' : ''}`} />
            : product.story ? <Cover book={{ p: product, title: product.story.title, author: '' }} className="w-full h-full !rounded-none" /> : <span className="w-full h-full grid place-items-center text-txt-3"><Package size={34} /></span>}
          {discountPct > 0
            ? <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-[#C62828] text-white text-[15px] font-black leading-none">-{discountPct}%</span>
            : BADGE_TEXT[product.badge] && <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-[#0D47A1] text-white text-[13px] font-extrabold leading-none">{BADGE_TEXT[product.badge]}</span>}
        </span>
        <span className="mt-2.5 text-[15px] lg:text-[16px] font-bold leading-[1.3] line-clamp-2" dir="auto">{title}</span>
      </Link>
      {product.isBook && product.bookInfo?.author && <span className="mt-0.5 text-[14px] font-semibold text-txt-2 line-clamp-1" dir="auto">{product.bookInfo.author}</span>}
      {(format || ruling) && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {format && <span className="px-2 py-0.5 rounded-[7px] bg-[#0D47A1] text-white text-[13px] font-black">{format}</span>}
          {ruling && <span className="px-2 py-0.5 rounded-[7px] bg-blue-light text-blue text-[13px] font-extrabold whitespace-nowrap">{ruling}</span>}
        </div>
      )}
      {colorHexes.length > 0 && (
        <div className="flex items-center gap-1.5 mt-2" aria-label={`${colorHexes.length} couleurs`}>
          {colorHexes.slice(0, 5).map((hex, i) => <span key={i} className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: hex }} />)}
          {colorHexes.length > 5 && <span className="text-[13px] font-bold text-txt-2">+{colorHexes.length - 5}</span>}
        </div>
      )}
      <div className="mt-auto pt-1.5 flex items-end justify-between gap-1 min-h-[52px]">
        <div className="min-w-0 self-center">
          {showStartingFrom && <span className="block text-[13px] font-semibold text-txt-2 leading-tight">À partir de</span>}
          {oldPrice > 0 && !showStartingFrom && <s className="block text-[13px] font-semibold text-txt-2 leading-tight">{formatPrice(oldPrice)}</s>}
          <span className={`block font-black leading-tight whitespace-nowrap ${priced ? 'text-[19px] lg:text-[21px]' : 'text-[15px] text-txt-2'}`}>{priced ? formatPrice(displayPrice) : 'Prix en boutique'}</span>
        </div>
        {soldOut
          ? <span className="self-center text-[14px] font-extrabold text-danger">Épuisé</span>
          : priced && <button type="button" onClick={handleAddToCart} aria-label={product.hasVariants ? `Choisir ${product.name}` : `Ajouter ${product.name} au panier`} className={`press w-[46px] h-[46px] shrink-0 rounded-[14px] grid place-items-center ${addFlash ? 'bg-[#1B7F45] text-white' : 'bg-[#FFC107] text-[#14213D]'}`}>{justAdded ? <Check size={23} strokeWidth={3} /> : <Plus size={24} strokeWidth={2.8} />}</button>}
      </div>
      <button type="button" onClick={handleFavorite} aria-pressed={fav} aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'} className="absolute top-0.5 right-0.5 w-11 h-11 grid place-items-center">
        <span className="w-9 h-9 rounded-full bg-white/90 grid place-items-center"><Heart size={20} className={`transition-transform duration-200 ${fav ? 'fill-[#C62828] text-[#C62828]' : 'text-txt-2'} ${heartPop ? 'scale-125' : ''}`} /></span>
      </button>
    </article>
  );
}
