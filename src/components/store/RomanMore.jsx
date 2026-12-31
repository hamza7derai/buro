import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useToast } from '../Toast';
import { buildWhatsAppLink } from '../../lib/contact';
import { hasPrice, isSoldOut } from '../../lib/shop';
import { byAuthor, seriesOfRoman, sortRomans } from '../../lib/romans';
import Cover from './Cover';
import RomanCard, { OldPrice, romanLink, romanPrice, Stock } from './RomanCard';
import { lineBtn, out } from './ui';

const h2 = 'text-[22px] lg:text-[28px] font-black leading-tight';
const grid = 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-x-3 gap-y-6 lg:gap-x-4';

export function RomanSeries({ book, books }) {
  const { addToCart } = useCart();
  const toast = useToast();
  const parts = seriesOfRoman(books, book);
  if (parts.length < 2) return null;
  const all = parts.every(x => !isSoldOut(x.p) && hasPrice(x.p) && !x.p.hasVariants);
  return (
    <section>
      <h2 className={`${h2} mb-2`}>Toute la série</h2>
      <ul>{parts.map(x => {
        const here = x.p.id === book.p.id;
        return <li key={x.p.id}><Link to={romanLink(x.p)} aria-current={here ? 'page' : undefined} className={`flex items-center gap-3.5 p-2 rounded-2xl ${here ? 'bg-blue-light' : ''}`}><Cover book={x} small className="w-[68px] shrink-0 !rounded-xl" /><span className="flex-1 min-w-0"><b className="block text-[17px] font-black leading-tight text-left" dir="auto">{x.title}</b><Stock p={x.p} />{x.part > 0 && <span className="text-[14px] font-bold text-txt-2">, partie {x.part}</span>}</span><b className="flex flex-col items-end text-[17px] font-black whitespace-nowrap"><OldPrice p={x.p} />{hasPrice(x.p) && romanPrice(x.p)}</b></Link></li>;
      })}</ul>
      {all ? <button onClick={() => { parts.forEach(x => addToCart(x.p)); toast(`${parts.length} parties dans le panier`); }} className={`${lineBtn} w-full mt-3`}>Prendre les {parts.length} parties</button>
        : <a href={buildWhatsAppLink(`Bonjour, je voudrais les ${parts.length} parties de : ${book.series}`)} {...out} className={`${lineBtn} w-full mt-3`}>Demander les {parts.length} parties</a>}
    </section>
  );
}

export function RomanNear({ book, books }) {
  const inSeries = new Set(seriesOfRoman(books, book).map(x => x.p.id).concat(book.p.id));
  const his = sortRomans(byAuthor(books, book.author).filter(x => !inSeries.has(x.p.id)));
  const seen = new Set([...inSeries, ...his.map(x => x.p.id)]);
  const others = books.filter(x => !seen.has(x.p.id));
  const alike = others.filter(x => x.genres.some(g => book.genres.includes(g)));
  // One book of each series, its first part.
  const near = sortRomans(alike.length ? alike : others.filter(x => x.lang === book.lang)).filter(x => { const s = seriesOfRoman(books, x); return s.length < 2 || s[0].p.id === x.p.id; });
  return (
    <>
      {his.length > 0 && <section><div className="mb-4 flex items-baseline justify-between gap-3"><h2 className={h2}>Du même auteur</h2>{his.length > 4 && <Link to={`/romans?auteur=${encodeURIComponent(book.author)}`} className="text-[16px] font-extrabold text-blue">Tout voir</Link>}</div><div className={grid}>{his.slice(0, 4).map(x => <RomanCard key={x.p.id} book={x} />)}</div></section>}
      {near.length > 0 && <section><h2 className={`${h2} mb-4`}>{alike.length ? 'Dans le même genre' : 'À lire aussi'}</h2><div className={grid}>{near.slice(0, 4).map(x => <RomanCard key={x.p.id} book={x} />)}</div></section>}
    </>
  );
}
