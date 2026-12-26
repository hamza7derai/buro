import { useEffect, useState } from 'react';
import Dot from './Dot';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ArrowLeft, BookOpen, Home, LayoutGrid, ListChecks, Search, ShoppingCart, User } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useFavorites } from '../context/FavoritesContext';
import { useShopTree } from '../hooks/useShopTree';
import { linkTo } from '../lib/shop';
import { SearchBar, SearchScreen } from './store/ShopSearch';
import StoreFooter from './StoreFooter';

const TABS = [
  { to: '/', icon: Home, label: 'Accueil', end: true },
  { to: '/categories', icon: LayoutGrid, label: 'Catégories' },
  { to: '/manuels', icon: BookOpen, label: 'Manuels' },
  { to: '/packs', icon: ListChecks, label: 'Ma liste' },
  { to: '/profil', icon: User, label: 'Profil' },
];
const Logo = ({ className }) => <Link to="/" className={`font-black text-white tracking-tight ${className}`}>younasser<span className="text-[#FFC107]">.</span></Link>;

function Count({ n }) {
  return n > 0 ? <span key={n} className="cart-badge-pulse absolute -top-0.5 -right-0.5 min-w-[21px] h-[21px] px-1 rounded-full bg-[#FFC107] text-[#14213D] text-[13px] font-black leading-[21px] text-center">{n}</span> : null;
}

export default function StoreLayout() {
  const { cartCount } = useCart();
  const { favCount } = useFavorites();
  const { tree } = useShopTree();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState(null); // { title, bar, search }, set by usePage
  const category = pathname.match(/^\/categories\/([^/]+)/)?.[1];
  const inside = category ? tree.find(c => (c.slug || c.id) === category)?.name || 'Catégories' : '';
  const home = pathname === '/';
  const deep = /^\/(produit|packs|checkout)\b./.test(`${pathname} `) && !/^\/packs\/?$/.test(pathname);

  // A new page starts at its top; going back keeps its place.
  const how = useNavigationType();
  useEffect(() => { if (how !== 'POP') window.scrollTo(0, 0); }, [pathname, how]);

  const top = 'h-[54px] flex items-center whitespace-nowrap hover:text-blue';
  return (
    <div className="shop min-h-screen bg-white text-txt-1 flex flex-col">
      <header className="sticky top-0 z-30 bg-[#0D47A1]">
        {/* Phone */}
        <div className="lg:hidden h-[60px] flex items-center px-2">
          {category
            ? <><button onClick={() => navigate('/categories')} aria-label="Toutes les catégories" className="press w-11 h-11 grid place-items-center text-white"><ArrowLeft size={26} /></button><span className="flex-1 min-w-0 truncate text-[18px] font-extrabold text-white">{inside}</span></>
            : page?.title ? <><button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))} aria-label="Retour" className="press w-11 h-11 shrink-0 grid place-items-center text-white"><ArrowLeft size={26} /></button><h1 className="flex-1 min-w-0 text-[20px] font-black text-white leading-[1.1] line-clamp-2"><bdi>{page.title}</bdi><Dot /></h1></>
            : <>{deep && <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))} aria-label="Retour" className="press w-11 h-11 grid place-items-center text-white"><ArrowLeft size={26} /></button>}<Logo className="flex-1 px-2 text-[27px]" /></>}
          {!home && page?.search !== false && <button onClick={() => setSearching(true)} aria-label="Rechercher" className="press w-11 h-11 grid place-items-center text-white"><Search size={25} strokeWidth={2.3} /></button>}
          <Link to="/panier" aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`} className="press relative w-11 h-11 grid place-items-center text-white"><ShoppingCart size={26} /><Count n={cartCount} /></Link>
        </div>
        {/* Computer */}
        <div className="hidden lg:flex items-center gap-8 max-w-[1248px] mx-auto px-6 py-4">
          <Logo className="text-[31px]" />
          <SearchBar />
          <Link to="/profil" className="relative h-12 flex items-center gap-2 text-white text-[16px] font-bold"><User size={24} /> Profil{favCount > 0 && <span className="text-[#FFC107] font-black">{favCount}</span>}</Link>
          <Link to="/panier" className="press h-12 px-4 rounded-[14px] bg-[#FFC107] text-[#14213D] flex items-center gap-2 text-[16px] font-black"><ShoppingCart size={23} /> Panier{cartCount > 0 && ` (${cartCount})`}</Link>
        </div>
      </header>

      <nav aria-label="Catégories" className="hidden lg:block border-b border-bord">
        <div className="max-w-[1248px] mx-auto px-6 min-h-[54px] flex flex-wrap items-center gap-x-6 text-[16px] font-bold">
          {tree.map(c => <Link key={c.id} to={linkTo(c)} aria-current={category === (c.slug || c.id) ? 'page' : undefined} className={`${top} border-y-4 border-transparent ${category === (c.slug || c.id) ? '!border-b-[#FFC107] text-blue font-black' : ''}`}>{c.name}</Link>)}
          <span className="flex-1" />
          <NavLink to="/manuels" className={({ isActive }) => `${top} text-blue font-black border-y-4 border-transparent ${isActive ? '!border-b-[#FFC107]' : ''}`}>Manuels</NavLink>
          <NavLink to="/packs" className={({ isActive }) => `${top} text-blue font-black border-y-4 border-transparent ${isActive ? '!border-b-[#FFC107]' : ''}`}>Ma liste</NavLink>
        </div>
      </nav>

      <main className="flex-1 w-full max-w-[1248px] mx-auto lg:px-6"><Outlet context={{ openSearch: () => setSearching(true), setPage }} /></main>
      <div className={page?.bar ? 'hidden lg:block' : ''}><StoreFooter /></div>

      <nav aria-label="Menu" hidden={!!page?.bar} className="lg:hidden [&[hidden]]:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-bord grid grid-cols-5 px-1 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]">
        {TABS.map(t => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `press min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[12px] ${isActive ? 'text-blue font-black' : 'text-txt-2 font-bold'}`}>
            {({ isActive }) => <><span className="relative"><t.icon size={24} strokeWidth={isActive ? 2.6 : 2} />{t.to === '/profil' && favCount > 0 && <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-[#FFC107]" />}</span>{t.label}</>}
          </NavLink>
        ))}
      </nav>
      {searching && <SearchScreen onClose={() => setSearching(false)} />}
    </div>
  );
}
