import { getPrice } from '../../lib/pricing';

const BADGE_TEXT = { nouveau: 'Nouveau', vedette: 'Vedette' };

export const promoPct = p => { const { price, oldPrice } = getPrice(p); return oldPrice > price && price > 0 ? Math.round((1 - price / oldPrice) * 100) : 0; };

// On the corner of a photo: the promotion of today, else the badge of the product.
export default function PhotoTag({ product }) {
  const pct = promoPct(product);
  if (pct > 0) return <span className="absolute top-2 left-2 z-[1] px-2.5 py-1 rounded-lg bg-[#C62828] text-white text-[15px] font-black leading-none">-{pct}%</span>;
  return BADGE_TEXT[product.badge] ? <span className="absolute top-2 left-2 z-[1] px-2.5 py-1 rounded-lg bg-[#0D47A1] text-white text-[13px] font-extrabold leading-none">{BADGE_TEXT[product.badge]}</span> : null;
}
