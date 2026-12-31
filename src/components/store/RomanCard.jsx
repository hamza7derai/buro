import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatPrice, getPrice } from '../../lib/pricing';
import { hasPrice, isSoldOut } from '../../lib/shop';
import Cover from './Cover';
import PhotoTag from './PhotoTag';
import { AddButton } from './ui';

export const romanLink = p => `/produit/${p.path || p.slug || p.id}`;
export const romanPrice = p => (hasPrice(p) ? formatPrice(getPrice(p).price).replace(',00', '') : 'Prix sur demande');
// The normal price, crossed out, during a promotion.
export const OldPrice = ({ p, className = '' }) => { const { oldPrice } = getPrice(p); return oldPrice > 0 ? <s className={`text-[14px] font-semibold text-txt-2 whitespace-nowrap ${className}`}>{formatPrice(oldPrice).replace(',00', '')}</s> : null; };
export const Stock = ({ p }) => (isSoldOut(p) ? <span className="text-[14px] font-extrabold text-[#8A5A00]">Sur commande</span> : <span className="text-[14px] font-extrabold text-success">En stock</span>);

export default function RomanCard({ book }) {
  const { addToCart } = useCart();
  const { p, title, author, part, series } = book;
  return (
    <article className="min-w-0 flex flex-col">
      <Link to={romanLink(p)} className="group flex flex-col">
        <span className="relative block"><Cover book={book} className="w-full" /><PhotoTag product={p} /></span>
        <span className="mt-2.5 text-[16px] font-black leading-tight line-clamp-2 text-left" dir="auto">{title}</span>
        {author && <span className="mt-0.5 text-[14px] font-semibold text-txt-2 line-clamp-1 text-left" dir="auto">{author}</span>}
        {series && part > 0 && <span className="text-[14px] font-extrabold text-blue">Partie {part}</span>}
      </Link>
      <div className="mt-auto pt-1.5 flex items-center justify-between gap-1 min-h-[56px]">
        <span className="min-w-0 flex flex-col"><OldPrice p={p} className="leading-tight" /><b className={`font-black ${hasPrice(p) ? 'text-[19px] whitespace-nowrap' : 'text-[15px]'}`}>{romanPrice(p)}</b><Stock p={p} /></span>
        {!isSoldOut(p) && hasPrice(p) && !p.hasVariants && <AddButton name={title} onAdd={() => addToCart(p)} />}
      </div>
    </article>
  );
}
