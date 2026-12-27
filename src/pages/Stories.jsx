import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import CachedImage from '../components/CachedImage';
import Dot from '../components/Dot';
import Loading from '../components/Loading';
import { useCategories } from '../hooks/useCategories';
import { useProducts } from '../hooks/useProducts';
import { useStories } from '../hooks/useStories';
import { formatPrice } from '../lib/pricing';
import { kidsShelf, langAge, readSeries, titlesOf } from '../lib/stories';

export default function Stories() {
  const { list, loading, failed } = useStories();
  const { products } = useProducts();
  const { categories, loading: loadingShelves } = useCategories();
  const shelf = kidsShelf(categories);
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 py-6 md:px-8">
        <div className="max-w-[860px] mx-auto flex items-center gap-4">
          <h1 className="flex-1 text-[28px] font-black leading-none tracking-tight">Histoires<Dot /></h1>
          {shelf && !failed && <Link to="/admin/histoires/nouvelle" className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] text-[17px] font-black flex items-center gap-2"><Plus size={21} /> Collection</Link>}
        </div>
      </header>
      <main className="max-w-[860px] md:max-w-[924px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        {failed && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Les collections ne se chargent pas. Publiez les nouvelles règles, puis rechargez la page.</p>}
        {!failed && !loadingShelves && !shelf && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Il faut d'abord la sous-catégorie « Histoires pour enfants » dans Catégories.</p>}
        {loading && <Loading />}
        {!loading && !failed && !list.length && <p className="bg-white rounded-2xl px-5 py-7 text-[18px] font-extrabold leading-snug">Une collection, c'est une série de petits livres : un prix, un âge, et la liste des titres.</p>}
        {list.map(s => {
          const all = titlesOf(s, products);
          const r = readSeries(s, products);
          const units = all.reduce((n, t) => n + Math.max(0, t.p.totalStock ?? 0), 0);
          return (
            <Link key={s.id} to={`/admin/histoires/${s.id}`} className="press bg-white rounded-2xl p-3.5 flex items-center gap-4">
              <span className="w-[64px] h-[84px] shrink-0 rounded-xl overflow-hidden bg-[#EAF0FA]">{s.image && <CachedImage src={s.image} alt="" className="w-full h-full object-contain" />}</span>
              <span className="flex-1 min-w-0 flex flex-col gap-0.5"><b className="text-[19px] font-black leading-tight"><bdi>{s.name}</bdi></b><span className="text-[15px] font-bold text-[#52617A]">{langAge(s, r.ages)}{s.isVisible === false && ', caché du site'}</span><span className="text-[15px] font-extrabold">{all.length ? `${all.length} titre${all.length > 1 ? 's' : ''}, ${units} en stock` : 'Pas encore de titre'}</span></span>
              <span className="text-right shrink-0"><b className="block text-[18px] font-black tabular-nums whitespace-nowrap">{formatPrice(s.price)}</b>{s.packPrice > 0 && <span className="block text-[14px] font-bold text-[#52617A]">Pack {formatPrice(s.packPrice)}</span>}</span>
            </Link>
          );
        })}
      </main>
    </div>
  );
}
