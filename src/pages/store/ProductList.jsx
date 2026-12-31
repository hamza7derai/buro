import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useProducts } from '../../hooks/useProducts';
import { useCategories } from '../../hooks/useCategories';
import ProductGrid, { GridSkeleton } from '../../components/store/ProductGrid';
import Dot from '../../components/Dot';
import { buildWhatsAppLink } from '../../lib/contact';
import { getPrice } from '../../lib/pricing';
import { searchShop, sortForShop } from '../../lib/shop';

const STEP = 40;

// /promotions and /recherche?q=
export default function ProductList({ promotions = false }) {
  const [params, setParams] = useSearchParams();
  const { products, loading } = useProducts();
  const { getCategoryName } = useCategories();
  const q = params.get('q') || '';
  const shown = Number(params.get('n')) || STEP;
  const list = useMemo(() => (promotions
    ? sortForShop(products.filter(p => p.isVisible !== false && getPrice(p).oldPrice), '')
    : searchShop(q, products, getCategoryName)), [promotions, q, products, getCategoryName]);

  return (
    <div className="px-4 lg:px-0 pt-5 lg:pt-8 flex flex-col gap-5">
      <div>
        <h1 className="text-[28px] lg:text-[40px] font-black leading-tight break-words">{promotions ? <>En promotion<Dot /></> : `« ${q} »`}</h1>
        {!loading && <p className="mt-1 text-[16px] font-bold text-txt-2">{list.length ? `${list.length} article${list.length > 1 ? 's' : ''}` : promotions ? 'Aucune promotion en ce moment.' : 'Aucun article trouvé.'}</p>}
      </div>
      {loading ? <GridSkeleton /> : <ProductGrid products={list.slice(0, shown)} />}
      {list.length > shown && <button onClick={() => setParams(p => { p.set('n', shown + STEP); return p; }, { replace: true, preventScrollReset: true })} className="press self-center h-[52px] px-7 rounded-[14px] border-2 border-blue text-blue text-[17px] font-extrabold">Voir plus</button>}
      {!loading && !list.length && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          {!promotions && <a href={buildWhatsAppLink(`Bonjour, je cherche : ${q}`)} target="_blank" rel="noopener noreferrer" className="press h-[52px] px-6 rounded-[14px] bg-[#FFC107] text-[17px] font-black flex items-center justify-center">Demander sur WhatsApp</a>}
          <Link to="/categories" className="press h-[52px] px-6 rounded-[14px] border-2 border-blue text-blue text-[17px] font-extrabold flex items-center justify-center">Voir les catégories</Link>
        </div>
      )}
    </div>
  );
}
