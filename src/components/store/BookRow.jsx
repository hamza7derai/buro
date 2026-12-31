import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatPrice, getPrice } from '../../lib/pricing';
import { hasPrice, isSoldOut } from '../../lib/shop';
import { promoPct } from './PhotoTag';
import { AddButton, Picture } from './ui';

// Several books side by side: shown whole, never cut.
const several = p => p.madeOf?.length > 0 || p.pieces?.length > 0 || /\bpack\b|\+/i.test(p.name || '');

export default function BookRow({ product, sub }) {
  const { addToCart } = useCart();
  const { price, oldPrice } = getPrice(product);
  const to = `/produit/${product.path || product.slug || product.id}`;
  return (
    <article className="py-3 border-t border-bord flex items-center gap-3.5">
      <Link to={to} className="flex-1 min-w-0 flex items-center gap-3.5">
        <Picture src={product.mainImage} book fill={!several(product)} className="w-[62px] h-[82px] lg:w-[70px] lg:h-[92px]" />
        <span className="flex-1 min-w-0">
          <span className="block text-[17px] font-extrabold leading-snug"><bdi>{product.name}</bdi></span>
          {sub && <span className="block text-[15px] font-semibold text-txt-2"><bdi>{sub}</bdi></span>}
          {hasPrice(product) ? <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[19px] font-black">{formatPrice(price)}{oldPrice > 0 && <s className="text-[15px] font-semibold text-txt-2">{formatPrice(oldPrice)}</s>}{oldPrice > 0 && <span className="px-2 py-1 rounded-lg bg-[#C62828] text-white text-[14px] font-black leading-none">-{promoPct(product)}%</span>}</span> : <span className="block mt-0.5 text-[15px] font-extrabold text-txt-2">Prix en boutique</span>}
        </span>
      </Link>
      {isSoldOut(product) ? <span className="text-[15px] font-extrabold text-danger">Épuisé</span> : hasPrice(product) && !product.hasVariants && <AddButton name={product.name} onAdd={() => addToCart(product)} />}
    </article>
  );
}
