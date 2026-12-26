import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Package, Search, X } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { useCategories } from '../../hooks/useCategories';
import { useShopTree } from '../../hooks/useShopTree';
import { flat } from '../../lib/codes';
import { formatPrice, getPrice } from '../../lib/pricing';
import { hasPrice, isSoldOut, linkTo, searchShop } from '../../lib/shop';
import CachedImage from '../CachedImage';

const PLACEHOLDER = 'Stylo, cahier, Super Maths…';

function useFound(text) {
  const { products } = useProducts();
  const { getCategoryName } = useCategories();
  const { tree } = useShopTree();
  return useMemo(() => {
    const q = flat(text).trim();
    if (q.length < 2) return null;
    const places = tree.flatMap(c => [{ to: linkTo(c), name: c.name, count: c.count }, ...c.children.flatMap(s => [{ to: linkTo(c, s), name: s.name, count: s.count }, ...s.children.map(t => ({ to: linkTo(c, s, t), name: `${s.name}, ${t.name}`, count: t.count }))])]);
    return { list: searchShop(text, products, getCategoryName), places: places.filter(x => flat(x.name).split(/[\s,&]+/).some(w => w.startsWith(q.replace(/[sx]$/, '')))).slice(0, 3) };
  }, [text, products, tree, getCategoryName]);
}

function Results({ found, text, max, onPick }) {
  if (!found) return null;
  const { list, places } = found;
  if (!list.length && !places.length) {
    return (
      <div className="px-5 py-6">
        <p className="text-[17px] font-extrabold">Rien trouvé pour « {text.trim()} »</p>
        <p className="text-[15px] font-semibold text-txt-2 mt-1">Essayez un seul mot, ou demandez-nous sur WhatsApp.</p>
      </div>
    );
  }
  return (
    <ul>
      {places.map(x => (
        <li key={x.to}><Link to={x.to} onClick={onPick} className="flex items-center gap-3 min-h-[52px] px-4 border-b border-bord text-[16px] font-extrabold text-blue hover:bg-surface-2"><span className="flex-1">{x.name}</span><span className="text-[14px] font-bold text-txt-2">{x.count}</span><ChevronRight size={18} /></Link></li>
      ))}
      {list.slice(0, max).map(p => (
        <li key={p.id}>
          <Link to={`/produit/${p.path || p.id}`} onClick={onPick} className="flex items-center gap-3 px-4 py-2 border-b border-bord hover:bg-surface-2">
            <span className="w-14 h-14 shrink-0 grid place-items-center text-txt-3">{p.mainImage ? <CachedImage src={p.mainImage} className="w-full h-full object-contain" /> : <Package size={22} />}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold leading-snug line-clamp-2" dir="auto">{p.name}</span>
              {isSoldOut(p) && <span className="text-[13px] font-extrabold text-danger">Épuisé</span>}
            </span>
            {hasPrice(p) && <span className="shrink-0 text-[16px] font-black">{formatPrice(getPrice(p).price || p.variantMinPrice)}</span>}
          </Link>
        </li>
      ))}
      {list.length > max && <li><Link to={`/recherche?q=${encodeURIComponent(text.trim())}`} onClick={onPick} className="flex items-center justify-center min-h-[52px] text-[16px] font-extrabold text-blue">Voir les {list.length} articles</Link></li>}
    </ul>
  );
}

// Computer: the field of the top bar, results under it.
export function SearchBar() {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();
  const found = useFound(open ? text : '');
  useEffect(() => {
    const out = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);
  const done = () => { setOpen(false); setText(''); };
  return (
    <div ref={box} className="relative flex-1" onKeyDown={e => e.key === 'Escape' && setOpen(false)}>
      <form role="search" onSubmit={e => { e.preventDefault(); if (text.trim()) { navigate(`/recherche?q=${encodeURIComponent(text.trim())}`); done(); } }} className="flex items-center gap-3 h-[52px] px-4 bg-white rounded-[14px] focus-within:ring-[3px] focus-within:ring-[#FFC107]">
        <Search size={22} strokeWidth={2.4} className="text-blue shrink-0" />
        <input type="text" enterKeyHint="search" value={text} onChange={e => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder={PLACEHOLDER} aria-label="Rechercher" autoComplete="off" className="flex-1 min-w-0 h-full bg-transparent outline-none text-[17px] font-semibold placeholder:text-txt-2" />
        {text && <button type="button" onClick={done} aria-label="Effacer" className="w-9 h-9 grid place-items-center text-txt-2"><X size={20} /></button>}
      </form>
      {open && found && <div className="absolute top-full inset-x-0 mt-2 max-h-[70vh] overflow-y-auto bg-white rounded-2xl shadow-2xl z-50"><Results found={found} text={text} max={8} onPick={done} /></div>}
    </div>
  );
}

// Phone: the whole screen, so that the keyboard hides nothing.
export function SearchScreen({ onClose }) {
  const [text, setText] = useState('');
  const navigate = useNavigate();
  const found = useFound(text);
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', esc); };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Rechercher" className="lg:hidden fixed inset-0 z-50 bg-white flex flex-col">
      <form role="search" onSubmit={e => { e.preventDefault(); if (text.trim()) { navigate(`/recherche?q=${encodeURIComponent(text.trim())}`); onClose(); } }} className="shrink-0 bg-[#0D47A1] px-2 py-2.5 flex items-center gap-1">
        <button type="button" onClick={onClose} aria-label="Fermer la recherche" className="press w-11 h-12 shrink-0 grid place-items-center text-white"><ArrowLeft size={26} /></button>
        <span className="flex-1 min-w-0 flex items-center h-12 pl-4 pr-1 mr-1 bg-white rounded-[14px]">
          <input autoFocus type="text" enterKeyHint="search" value={text} onChange={e => setText(e.target.value)} placeholder={PLACEHOLDER} aria-label="Rechercher" autoComplete="off" className="flex-1 min-w-0 h-full bg-transparent outline-none text-[17px] font-semibold placeholder:text-txt-2" />
          {text && <button type="button" onClick={() => setText('')} aria-label="Effacer" className="w-10 h-10 grid place-items-center text-txt-2"><X size={20} /></button>}
        </span>
      </form>
      <div className="flex-1 overflow-y-auto"><Results found={found} text={text} max={30} onPick={onClose} /></div>
    </div>
  );
}
