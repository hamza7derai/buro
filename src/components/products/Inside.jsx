import { useProducts } from '../../hooks/useProducts';
import { insideOf } from '../../lib/compose';
import { isCounted } from '../../lib/stock';

// What a pack made by the shop holds. Its stock is theirs: the one we have the
// least of says how many packs can be sold.
export default function Inside({ product }) {
  const { products } = useProducts();
  const inside = insideOf(product, new Map(products.map(p => [p.id, p])));
  const n = product.totalStock ?? 0;
  const least = m => Math.floor(m.choices.reduce((s, p) => s + Math.max(0, p.totalStock ?? 0), 0) / m.quantity);
  return (
    <section className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col">
      <h3 className="text-[16px] font-black mb-1">{n > 0 ? `De quoi en faire ${n}` : 'Il manque un article pour en faire un'}</h3>
      {inside.map((m, i) => m.choices.map((p, k) => (
        <div key={p.id} className={`flex items-baseline justify-between gap-3 text-[16px] font-bold ${k ? 'pb-1.5' : `py-1.5 ${i ? 'border-t border-[#DCE5F2]' : ''}`}`}>
          <span>{k > 0 && <span className="text-[#52617A]">ou </span>}{m.quantity > 1 && `${m.quantity} × `}<bdi>{p.name}</bdi></span>
          <span className={`shrink-0 font-black tabular-nums ${least(m) <= n && (p.totalStock ?? 0) <= (p.lowStockThreshold ?? 3) ? 'text-[#A33B00]' : ''}`}>{isCounted(p) ? p.totalStock ?? 0 : 'à compter'}</span>
        </div>
      )))}
    </section>
  );
}
