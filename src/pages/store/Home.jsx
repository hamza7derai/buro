import { useMemo } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { BookOpen, ChevronRight, Package, Search } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { useShopTree } from '../../hooks/useShopTree';
import ProductGrid, { GridSkeleton } from '../../components/store/ProductGrid';
import { Skeleton } from '../../components/Skeleton';
import { categoryImage } from '../../lib/categoryIcons';
import { hasPrice, linkTo, sortForShop } from '../../lib/shop';
import { getPrice } from '../../lib/pricing';
import { coranShelf } from '../../lib/coran';
import Dot from '../../components/Dot';

const LEVELS = ['Maternelle', 'Primaire', 'Collège', 'Lycée'];
const h2 = 'text-[22px] lg:text-[28px] font-black leading-tight';
// Four products on a phone, five in one row on a computer.
const row = 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-6 lg:gap-x-4';
const fifth = i => (i === 4 ? 'max-lg:!hidden' : '');

export default function Home() {
  const { products, loading } = useProducts();
  const { tree, loading: treeLoading } = useShopTree();
  const { openSearch } = useOutletContext();
  const coran = useMemo(() => !!coranShelf(tree)?.corans.length, [tree]);

  const { promos, best } = useMemo(() => {
    const list = products.filter(p => p.isVisible !== false && !p.isManuel && hasPrice(p));
    const off = p => { const { price, oldPrice } = getPrice(p); return oldPrice ? 1 - price / oldPrice : 0; };
    const inPromo = list.filter(p => off(p) > 0).sort((a, b) => off(b) - off(a));
    const chosen = list.filter(p => p.isFeatured);
    const sold = list.filter(p => !p.isFeatured && p.totalSold > 0).sort((a, b) => b.totalSold - a.totalSold);
    return { promos: sortForShop(inPromo, 'given'), best: sortForShop([...chosen, ...sold], 'given').slice(0, 5) };
  }, [products]);

  return (
    <>
      <div className="lg:hidden bg-[#0D47A1] px-4 pb-4 rounded-b-[22px]">
        <button onClick={openSearch} className="press w-full h-[52px] px-4 rounded-[14px] bg-white flex items-center gap-2.5 text-[17px] font-semibold text-txt-2"><Search size={22} strokeWidth={2.4} className="text-blue" /> Stylo, cahier, Super Maths…</button>
      </div>

      <div className="px-4 lg:px-0 pt-[18px] lg:pt-7 flex flex-col gap-8 lg:gap-14">
        <section aria-label="Accès rapide" className="flex flex-col lg:flex-row gap-2.5 lg:gap-[18px]">
          <Link to="/packs" className="press relative overflow-hidden min-h-[168px] lg:min-h-[340px] lg:flex-1 p-[18px] lg:p-10 rounded-[20px] lg:rounded-[26px] bg-[#FFC107] flex flex-col justify-between gap-4">
            <img src={`${import.meta.env.BASE_URL}images/liste.webp`} alt="" className="absolute right-[-8px] bottom-[-8px] w-[172px] h-[172px] lg:right-1.5 lg:bottom-[-6px] lg:w-[344px] lg:h-[344px] object-contain" />
            <span className="relative w-[180px] lg:w-[380px]">
              <h1 className="text-[26px] lg:text-[50px] font-black leading-[1.05]">Votre liste scolaire<span className="hidden lg:inline">, on s'en occupe.</span></h1>
              <span className="block mt-1.5 lg:mt-3.5 text-[15px] lg:text-[18px] font-bold leading-snug lg:w-[330px]"><span className="hidden lg:inline">Choisissez l'école et la classe. </span>On prépare tout.</span>
            </span>
            <span className="relative self-start h-11 lg:h-[54px] px-4 lg:px-6 rounded-xl lg:rounded-[14px] bg-[#14213D] text-white flex items-center text-[15px] lg:text-[17px] font-extrabold">Choisir mon école</span>
          </Link>
          <Link to="/manuels" className="press lg:hidden h-[76px] px-[18px] rounded-[20px] bg-[#0D47A1] text-white flex items-center gap-3.5">
            <BookOpen size={29} className="text-[#FFC107] shrink-0" />
            <span className="flex-1"><b className="block text-[19px] font-black leading-tight">Manuels scolaires</b><span className="text-[14px] font-semibold text-[#DCE8FA]">Par classe, matière ou titre</span></span>
            <ChevronRight size={23} strokeWidth={2.6} />
          </Link>
          <div className="hidden lg:flex w-[384px] px-[30px] pt-[34px] pb-[30px] rounded-[26px] bg-[#0D47A1] text-white flex-col justify-between gap-6">
            <Link to="/manuels"><h2 className="text-[32px] font-black leading-[1.08]">Manuels scolaires</h2><p className="mt-2.5 text-[17px] font-semibold text-[#DCE8FA]">Par classe, matière ou titre</p></Link>
            <div className="grid grid-cols-2 gap-2.5">{LEVELS.map(l => <Link key={l} to={`/manuels?niveau=${encodeURIComponent(l)}`} className="press h-14 rounded-[14px] bg-white text-blue flex items-center justify-center text-[17px] font-extrabold">{l}</Link>)}</div>
          </div>
        </section>

        {coran && (
          <Link to="/coran" className="press overflow-hidden rounded-[20px] lg:rounded-[26px] bg-blue-light flex items-stretch min-h-[148px] lg:min-h-[220px]">
            <img src={`${import.meta.env.BASE_URL}images/coran.jpg`} alt="" loading="lazy" className="w-[42%] lg:w-[340px] shrink-0 object-cover " />
            <span className="flex-1 min-w-0 p-4 lg:p-10 flex flex-col justify-center">
              <span className="text-[24px] lg:text-[38px] font-black leading-[1.08]">Le Coran<Dot /></span>
              <span className="mt-1.5 lg:mt-3 text-[15px] lg:text-[19px] font-semibold leading-snug text-txt-2">Warsh et Hafs, de la poche au très grand format</span>
              <span className="mt-2.5 lg:mt-4 text-[16px] lg:text-[18px] font-extrabold text-blue flex items-center gap-1">Choisir la taille <ChevronRight size={20} strokeWidth={2.8} /></span>
            </span>
          </Link>
        )}

        <section aria-label="Catégories">
          <h2 className={`${h2} mb-3 lg:mb-[18px]`}>Catégories</h2>
          <div className="grid grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5 lg:gap-3.5">
            {treeLoading && !tree.length && Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className={`h-[156px] lg:h-[270px] !rounded-[20px] ${i ? '' : 'max-lg:col-span-2 max-lg:!h-32'}`} />)}
            {tree.map((c, i) => <CategoryTile key={c.id} cat={c} wide={i === 0 && tree.length % 2 === 1} />)}
          </div>
        </section>

        {loading && <GridSkeleton count={4} className={row} />}
        {promos.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-2 lg:mb-3"><h2 className={h2}>En promotion</h2>{promos.length > 4 && <Link to="/promotions" className="h-11 flex items-center text-[15px] lg:text-[16px] font-extrabold text-blue">Voir tout</Link>}</div>
            <ProductGrid products={promos.slice(0, 5)} className={row} cardClass={fifth} />
          </section>
        )}
        {best.length > 0 && (
          <section>
            <h2 className={`${h2} mb-3`}>Les plus demandés</h2>
            <ProductGrid products={best} className={row} cardClass={fifth} />
          </section>
        )}
      </div>
    </>
  );
}

function CategoryTile({ cat, wide }) {
  const image = categoryImage(cat);
  const inside = cat.children.slice(0, 4).map(c => c.name).join(', ');
  const picture = image ? <img src={image} alt="" loading="lazy" className="w-full h-full object-contain mix-blend-multiply" /> : <Package size={46} strokeWidth={1.5} className="text-blue" />;
  return (
    <Link to={linkTo(cat)} className={`press min-w-0 rounded-[20px] lg:rounded-[22px] bg-blue-light flex lg:flex-col lg:p-5 lg:pt-6 ${wide ? 'max-lg:col-span-2 h-32 lg:h-auto pl-[18px] pr-3 items-center justify-between gap-3 lg:gap-0 lg:items-stretch lg:justify-start' : 'h-[156px] lg:h-auto flex-col justify-between lg:justify-start p-3.5 pb-3'}`}>
      <span className="min-w-0 lg:order-2 lg:mt-[18px]">
        <span className={`block font-black leading-[1.15] ${wide ? 'text-[20px]' : 'text-[17px]'} lg:text-[19px]`}>{cat.name}</span>
        {inside && <span className={`mt-1.5 text-[14px] lg:text-[15px] font-semibold leading-snug text-txt-2 ${wide ? 'line-clamp-2' : 'hidden lg:line-clamp-3'}`}>{inside}</span>}
      </span>
      <span className={`shrink-0 grid place-items-center lg:order-1 lg:self-center lg:w-[132px] lg:h-[126px] ${wide ? 'w-[126px] h-28' : 'self-end w-[88px] h-[84px]'}`}>{picture}</span>
    </Link>
  );
}
