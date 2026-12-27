import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../../hooks/useProducts';
import { shortGrade } from '../../lib/schoolLists';
import { allSeries, seriesWith } from '../../lib/series';
import { isCounted } from '../../lib/stock';

// On a manuel: the other classes of its series, with their stock.
export default function SeriesLinks({ product, onOpen }) {
  const { products } = useProducts();
  const series = useMemo(() => (product?.isManuel ? seriesWith(allSeries(products), product) : null), [products, product]);
  if (!series) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3"><h3 className="text-[17px] font-black">Série : <bdi>{series.name}</bdi></h3><Link to={`/admin/series?serie=${encodeURIComponent(series.key)}`} className="press shrink-0 min-h-11 flex items-center text-[16px] font-extrabold text-[#0D47A1] underline">Voir</Link></div>
      <div className="flex flex-wrap gap-2">{series.books.map(({ p, grade }) => (
        <button key={p.id} type="button" disabled={p.id === product.id} onClick={() => onOpen(p)} aria-label={p.name} className={`press min-h-12 px-3.5 rounded-xl text-left text-[16px] font-extrabold leading-tight ${p.id === product.id ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA]'}`}>{shortGrade(grade) || 'Sans classe'}<span className={`block text-[14px] font-bold ${p.id === product.id ? 'text-[#DCE8FA]' : 'text-[#52617A]'}`}>{isCounted(p) ? `${p.totalStock ?? 0} en stock` : 'à compter'}</span></button>
      ))}</div>
    </section>
  );
}
