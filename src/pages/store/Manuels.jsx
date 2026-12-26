import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import { AddButton, blueBtn, h1, h2, out, Picture } from '../../components/store/ui';
import { Skeleton } from '../../components/Skeleton';
import { flat } from '../../lib/codes';
import { buildWhatsAppLink } from '../../lib/contact';
import { MANUEL_CLASSES, MANUEL_MATIERES, MANUEL_NIVEAUX } from '../../lib/manuelLevels';
import { formatPrice, getPrice } from '../../lib/pricing';
import { shortGrade } from '../../lib/schoolLists';
import { hasPrice, isSoldOut, searchShop, sortForShop } from '../../lib/shop';
import Dot from '../../components/Dot';

const REST = 'Autres';
const KEY = 'younasser_classe';
const remembered = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };

function Book({ product }) {
  const { addToCart } = useCart();
  const { price, oldPrice } = getPrice(product);
  const sub = [product.manuelInfo?.edition || product.brand, product.manuelInfo?.year].filter(Boolean).join(', ');
  const to = `/produit/${product.path || product.slug || product.id}`;
  return (
    <article className="py-3 border-t border-bord flex items-center gap-3.5">
      <Link to={to} className="flex-1 min-w-0 flex items-center gap-3.5">
        <Picture src={product.mainImage} book className="w-[62px] h-[82px] lg:w-[70px] lg:h-[92px]" />
        <span className="flex-1 min-w-0">
          <span className="block text-[17px] font-extrabold leading-snug"><bdi>{product.name}</bdi></span>
          {sub && <span className="block text-[15px] font-semibold text-txt-2"><bdi>{sub}</bdi></span>}
          {hasPrice(product) ? <span className="block mt-0.5 text-[19px] font-black">{formatPrice(price)}{oldPrice > 0 && <s className="ml-2 text-[15px] font-semibold text-txt-2">{formatPrice(oldPrice)}</s>}</span> : <span className="block mt-0.5 text-[15px] font-extrabold text-txt-2">Prix en boutique</span>}
        </span>
      </Link>
      {isSoldOut(product) ? <span className="text-[15px] font-extrabold text-danger">Épuisé</span> : hasPrice(product) && !product.hasVariants && <AddButton name={product.name} onAdd={() => addToCart(product)} />}
    </article>
  );
}

// Older books hold "CE1" where the list says "CE1 / 2AP": the same class.
const plain = g => flat(g).replace(/\s+/g, '');
function classOf(level, grade) {
  if (!grade?.trim()) return REST;
  const parts = grade.split('/').map(plain);
  const known = MANUEL_CLASSES[level] || [];
  return known.find(c => plain(c) === plain(grade)) || known.find(c => c.includes(' / ') && c.split('/').some(x => parts.includes(plain(x)))) || grade.trim();
}

const Books = ({ list }) => list.map(p => <Book key={p.id} product={p} />);

export default function Manuels() {
  usePage('Manuels scolaires', { search: false });
  const { products, loading } = useProducts();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';

  // Only levels and classes that have books.
  const levels = useMemo(() => {
    const m = new Map();
    products.filter(p => p.isManuel && p.isVisible !== false).forEach(p => {
      const level = MANUEL_NIVEAUX.includes(p.manuelInfo?.level) ? p.manuelInfo.level : REST;
      const grade = classOf(level, p.manuelInfo?.grade);
      if (!m.has(level)) m.set(level, new Map());
      m.get(level).set(grade, [...(m.get(level).get(grade) || []), p]);
    });
    const order = l => (list => x => { const i = list.indexOf(x); return x === REST ? 99 : i < 0 ? 50 : i; })(MANUEL_CLASSES[l] || []);
    return [...MANUEL_NIVEAUX, REST].filter(l => m.has(l)).map(l => ({ name: l, grades: [...m.get(l)].map(([name, books]) => ({ name, books })).sort((a, b) => order(l)(a.name) - order(l)(b.name) || a.name.localeCompare(b.name)) }));
  }, [products]);

  const last = remembered();
  const level = levels.find(l => l.name === params.get('niveau')) || levels.find(l => l.name === last.niveau) || levels.find(l => l.name === 'Primaire') || levels[0];
  const grade = level && (level.grades.find(g => g.name === params.get('classe')) || level.grades.find(g => g.name === last.classe) || level.grades[0]);
  useEffect(() => { if (grade) sessionStorage.setItem(KEY, JSON.stringify({ niveau: level.name, classe: grade.name })); }, [level?.name, grade?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useMemo(() => (q.trim() ? searchShop(q, products.filter(p => p.isManuel), () => '').slice(0, 60) : null), [q, products]);
  const groups = useMemo(() => {
    const m = new Map();
    sortForShop(grade?.books || []).forEach(p => { const s = p.manuelInfo?.subject || REST; m.set(s, [...(m.get(s) || []), p]); });
    const at = s => { const i = MANUEL_MATIERES.indexOf(s); return s === REST ? 99 : i < 0 ? 50 : i; };
    return [...m].sort((a, b) => at(a[0]) - at(b[0]));
  }, [grade]);
  const go = next => setParams(next, { replace: true, preventScrollReset: true });

  const search = (
    <label className="h-[52px] px-4 rounded-[14px] bg-white lg:border-2 lg:border-[#C9D5E8] lg:focus-within:border-blue flex items-center gap-2.5">
      <Search size={22} strokeWidth={2.4} className="text-blue shrink-0" />
      <input type="search" value={q} onChange={e => go(e.target.value ? { q: e.target.value } : {})} placeholder="Titre du livre" aria-label="Titre du livre" autoComplete="off" className="flex-1 min-w-0 bg-transparent text-[17px] font-semibold text-txt-1 placeholder:text-txt-2" style={{ outline: 'none' }} />
    </label>
  );
  return (
    <>
      <div className="lg:hidden bg-[#0D47A1] px-4 pb-4 rounded-b-[22px]">{search}</div>
      <div className="px-4 lg:px-0 pt-[18px] lg:pt-8 grid lg:grid-cols-[320px_1fr] gap-7 lg:gap-14 items-start">
        <div className="flex flex-col gap-6">
          <h1 className={h1}>Manuels<Dot /></h1>
          <div className="hidden lg:block">{search}</div>
          {!found && level && (
            <section aria-label="Classe" className="flex flex-col gap-3">
              {levels.length > 1 && <div role="group" aria-label="Niveau" className="flex flex-wrap gap-2">{levels.map(l => <button key={l.name} aria-pressed={l === level} onClick={() => go({ niveau: l.name })} className={`press h-[46px] px-4 rounded-full border-2 text-[16px] font-extrabold ${l === level ? 'bg-[#14213D] border-[#14213D] text-white' : 'border-[#C9D5E8]'}`}>{l.name}</button>)}</div>}
              <div role="group" aria-label="Classe" className="grid grid-cols-3 gap-2">{level.grades.map(g => <button key={g.name} aria-pressed={g === grade} onClick={() => go({ niveau: level.name, classe: g.name })} className={`press min-h-[58px] px-1.5 rounded-2xl text-[18px] font-black leading-tight ${g === grade ? 'bg-[#FFC107]' : 'bg-blue-light'}`}>{shortGrade(g.name)}</button>)}</div>
            </section>
          )}
          <Missing className="hidden lg:flex" q={q} />
        </div>
        <div className="min-w-0">
          {loading ? <div className="flex flex-col gap-4">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}</div>
            : found ? <section><h2 className={`${h2} mb-2`}>{found.length ? `${found.length} livre${found.length > 1 ? 's' : ''}` : 'Aucun livre avec ce titre'}</h2><div className="lg:columns-2 lg:gap-10"><Books list={found} /></div></section>
              : <div className="lg:columns-2 lg:gap-10">{groups.map(([name, list]) => <section key={name} className="pb-7 lg:break-inside-avoid-column"><h2 className={`${h2} mb-2`}>{name}</h2><Books list={list} /></section>)}</div>}
          <Missing className="lg:hidden mt-2 flex" q={q} />
        </div>
      </div>
    </>
  );
}

function Missing({ className, q }) {
  return (
    <section className={`${className} bg-surface-2 rounded-[20px] p-[18px] flex-col gap-3`}>
      <div><h2 className={h2}>Un livre manque ?</h2><p className="mt-1 text-[16px] font-semibold text-txt-2">Envoyez son nom ou une photo. On vous dit si on peut le trouver.</p></div>
      <a href={buildWhatsAppLink(`Bonjour, je cherche ce livre : ${q}`)} {...out} className={blueBtn}>Envoyer sur WhatsApp</a>
    </section>
  );
}
