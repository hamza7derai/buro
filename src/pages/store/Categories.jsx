import { Link } from 'react-router-dom';
import { BookOpen, ListChecks, Package } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { useShopTree } from '../../hooks/useShopTree';
import { categoryImage } from '../../lib/categoryIcons';
import { linkTo } from '../../lib/shop';
import Dot from '../../components/Dot';

const chip = 'press min-h-11 px-3.5 rounded-[13px] bg-white flex items-center text-[15px] font-extrabold hover:text-blue';

// Everything at once: a client goes straight to the subcategory.
export default function Categories() {
  const { tree, loading } = useShopTree();
  return (
    <div className="px-4 lg:px-0 pt-5 lg:pt-8 flex flex-col gap-3 lg:gap-4">
      <h1 className="text-[30px] lg:text-[40px] font-black leading-tight">Catégories<Dot /></h1>
      {loading && !tree.length && Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-40 !rounded-[20px]" />)}
      <div className="grid lg:grid-cols-2 gap-3 lg:gap-4">
        {tree.map(c => {
          const image = categoryImage(c);
          return (
            <section key={c.id} className="rounded-[20px] bg-blue-light p-3.5 lg:p-5">
              <Link to={linkTo(c)} className="press flex items-center gap-3.5">
                <span className="w-[72px] h-[66px] shrink-0 grid place-items-center">{image ? <img src={image} alt="" className="w-full h-full object-contain mix-blend-multiply" /> : <Package size={38} strokeWidth={1.5} className="text-blue" />}</span>
                <span className="min-w-0"><h2 className="text-[20px] lg:text-[22px] font-black leading-tight">{c.name}</h2><span className="text-[15px] font-semibold text-txt-2">{c.count} article{c.count > 1 ? 's' : ''}</span></span>
              </Link>
              {c.children.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{c.children.map(s => <Link key={s.id} to={linkTo(c, s)} className={chip}>{s.name}</Link>)}</div>}
            </section>
          );
        })}
        <Link to="/manuels" className="press rounded-[20px] bg-[#0D47A1] text-white p-5 flex items-center gap-4 text-[20px] font-black"><BookOpen size={32} className="text-[#FFC107]" /> Manuels scolaires</Link>
        <Link to="/packs" className="press rounded-[20px] bg-[#FFC107] p-5 flex items-center gap-4 text-[20px] font-black"><ListChecks size={32} /> Ma liste scolaire</Link>
      </div>
    </div>
  );
}
