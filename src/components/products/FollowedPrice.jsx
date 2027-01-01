import PromoTag from '../PromoTag';
import { formatPrice, getPrice } from '../../lib/pricing';

// The price of a pack that follows its articles: read only.
export default function FollowedPrice({ product }) {
  const { price, oldPrice } = getPrice(product);
  const n = product.insidePrices.reduce((s, x) => s + x.quantity, 0);
  return (
    <div className="bg-[#F3F6FB] rounded-2xl p-4 flex items-center justify-between gap-3">
      <span className="text-[16px] font-extrabold">Prix de vente<span className="block text-[14px] font-bold text-[#52617A]">Le total de ses {n} articles. Changez le prix d'un article, le pack suit.</span></span>
      {oldPrice ? <PromoTag price={price} oldPrice={oldPrice} /> : <span className="shrink-0 text-[20px] font-black tabular-nums">{formatPrice(price)}</span>}
    </div>
  );
}
