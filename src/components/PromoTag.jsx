import { formatPrice } from '../lib/pricing';

// Seen from the other side of the counter: large, and the only red in the row.
export default function PromoTag({ price, oldPrice }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 whitespace-nowrap text-[16px] font-black tabular-nums text-[#14213D]">
      <span className="rounded-lg bg-[#B3261E] text-white px-2.5 py-1 leading-none">PROMO -{Math.round((1 - price / oldPrice) * 100)}%</span>
      <s className="font-bold text-[#52617A]">{formatPrice(oldPrice)}</s> <span>{formatPrice(price)}</span>
    </span>
  );
}
