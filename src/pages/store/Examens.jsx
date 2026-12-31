import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Check, Plus } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useCategories } from '../../hooks/useCategories';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import CachedImage from '../../components/CachedImage';
import Dot from '../../components/Dot';
import { Skeleton } from '../../components/Skeleton';
import BookRow from '../../components/store/BookRow';
import { blueBtn, Choice, h2, out, primary } from '../../components/store/ui';
import { insideOf } from '../../lib/compose';
import { buildWhatsAppLink } from '../../lib/contact';
import { bySubject, EXAM_OF, examBooks, examClasses, readExam, sortExams } from '../../lib/examens';
import { formatPrice, getPrice } from '../../lib/pricing';
import { shortGrade } from '../../lib/schoolLists';
import { hasPrice, isSoldOut } from '../../lib/shop';

// What the name does not already say.
const moreThan = ({ p, collection, term }) => { const said = p.name.toLowerCase(); return [!said.includes(collection.toLowerCase()) && collection, term && !/semestre/.test(said) && `Semestre ${term}`].filter(Boolean).join(', '); };

// The covers of its books when the pack has no photo of its own.
function Covers({ pack, inside }) {
  if (pack.mainImage) return <CachedImage src={pack.mainImage} alt="" className="block w-full h-full object-contain" />;
  const covers = inside.map(p => p.mainImage).filter(Boolean).slice(0, 4);
  if (!covers.length) return <BookOpen size={44} className="text-blue" />;
  return <span className="flex justify-center px-6">{covers.map((src, i) => <CachedImage key={src} src={src} alt="" className="h-[150px] w-auto max-w-[112px] object-cover rounded-md shadow-[0_3px_10px_rgba(20,33,61,.28)]" style={{ marginLeft: i ? -44 : 0, zIndex: 4 - i, position: 'relative' }} />)}</span>;
}

function Pack({ product, byId }) {
  const { addToCart } = useCart();
  const [done, setDone] = useState(false);
  const inside = insideOf(product, byId).map(m => m.choices[0]);
  const names = inside.map(p => readExam(p).subject || p.name);
  const { price, oldPrice } = getPrice(product);
  const add = () => { addToCart(product); setDone(true); setTimeout(() => setDone(false), 1200); };
  return (
    <article className="rounded-[22px] bg-blue-light overflow-hidden flex flex-col sm:flex-row">
      <Link to={`/produit/${product.path || product.id}`} aria-label={product.name} className={product.mainImage ? 'h-[300px] sm:w-[300px] shrink-0 bg-white p-3 border-2 border-b-0 sm:border-b-2 sm:border-r-0 border-blue-light rounded-t-[22px] sm:rounded-tr-none sm:rounded-bl-[22px]' : 'h-[196px] sm:h-auto sm:w-[300px] shrink-0 grid place-items-center py-5'}><Covers pack={product} inside={inside} /></Link>
      <div className={`flex-1 bg-blue-light px-[18px] pb-[18px] sm:p-6 flex flex-col gap-2.5 ${product.mainImage ? 'pt-4' : ''}`}>
        <h3 className="text-[22px] font-black leading-tight"><bdi>{product.name}</bdi></h3>
        {names.length > 0 && <p className="text-[16px] font-bold text-txt-2 leading-snug">{names.length} livres : {names.join(', ')}</p>}
        <p className="text-[28px] font-black leading-none">{hasPrice(product) ? formatPrice(price) : 'Prix en boutique'}{oldPrice > 0 && <s className="ml-2.5 text-[17px] font-semibold text-txt-2">{formatPrice(oldPrice)}</s>}</p>
        {isSoldOut(product) ? <p className="text-[16px] font-extrabold text-danger">Épuisé pour le moment</p> : hasPrice(product) && <button onClick={add} className={`${primary} mt-1.5 sm:self-start ${done ? '!bg-success !text-white' : ''}`}>{done ? <Check size={22} strokeWidth={3} /> : <Plus size={22} strokeWidth={3} />}{done ? 'Dans le panier' : 'Ajouter le pack'}</button>}
      </div>
    </article>
  );
}

export default function Examens() {
  usePage("Préparer l'examen", { search: false });
  const { products, loading } = useProducts();
  const { categories } = useCategories();
  const [params, setParams] = useSearchParams();
  const all = useMemo(() => examBooks(products, categories), [products, categories]);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const classes = examClasses(all);
  const grade = classes.find(c => c === params.get('classe') || shortGrade(c) === params.get('classe')) || classes.find(c => c === '1BAC') || classes[0] || '';
  const here = all.filter(b => b.grade === grade);
  const kinds = [...new Set(here.map(b => b.collection))].filter(Boolean).sort();
  const subjects = bySubject(here.filter(b => !b.pack)).map(([s]) => s);
  const terms = [1, 2].filter(t => here.some(b => b.term === t));
  const pick = (key, list) => { const v = params.get(key) || ''; return list.map(String).includes(v) ? v : ''; };
  const kind = pick('collection', kinds);
  const subject = pick('matiere', subjects);
  const term = pick('semestre', terms);
  const set = (key, value) => setParams(old => { const q = new URLSearchParams(old); if (value) q.set(key, value); else q.delete(key); return q; }, { replace: true, preventScrollReset: true });
  // A book for the whole year stays when a semester is chosen.
  const shown = sortExams(here.filter(b => (!kind || b.collection === kind) && (!term || !b.term || b.term === Number(term))));
  const packs = subject ? [] : shown.filter(b => b.pack);
  const books = bySubject(shown.filter(b => !b.pack && (!subject || (b.subject || 'Autres') === subject)));

  return (
    <div className="px-4 lg:px-0 pt-4 lg:pt-8 pb-4 flex flex-col gap-6 lg:gap-8">
      <div>
        <h1 className="text-[29px] lg:text-[48px] font-black leading-[1.08] tracking-tight">Prêt pour l'examen<Dot /></h1>
        <p className="mt-2 text-[16px] lg:text-[20px] font-semibold leading-snug text-txt-2 max-w-[44ch]">Cours résumés, exercices et examens corrigés. Choisissez votre classe.</p>
      </div>
      {loading && !all.length ? [1, 2, 3].map(i => <Skeleton key={i} className="h-28" />) : !all.length ? <a href={buildWhatsAppLink('Bonjour, je cherche un livre pour préparer un examen.')} {...out} className={blueBtn}>Demander sur WhatsApp</a> : (
        <>
          <section className="flex flex-col gap-3 lg:max-w-[760px]">
            <div role="group" aria-label="Classe" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">{classes.map(c => (
              <button key={c} aria-pressed={c === grade} onClick={() => setParams({ classe: shortGrade(c) }, { replace: true, preventScrollReset: true })} className={`press min-h-[68px] rounded-2xl px-2 leading-tight ${c === grade ? 'bg-[#FFC107]' : 'bg-blue-light'}`}>
                <span className="block text-[20px] font-black">{shortGrade(c)}</span>{EXAM_OF[c] && <span className={`block text-[15px] font-bold ${c === grade ? 'text-[#14213D]' : 'text-txt-2'}`}>{EXAM_OF[c]}</span>}
              </button>
            ))}</div>
            <div className="flex flex-wrap gap-2.5 *:flex-1 *:basis-[140px]">
              {subjects.length > 1 && <Choice label="Matière" value={subject} onChange={v => set('matiere', v)} options={[['', 'Toutes'], ...subjects.map(s => [s, s])]} />}
              {kinds.length > 1 && <Choice label="Collection" value={kind} onChange={v => set('collection', v)} options={[['', 'Toutes'], ...kinds.map(k => [k, k])]} />}
              {terms.length > 1 && <Choice label="Semestre" value={term} onChange={v => set('semestre', v)} options={[['', 'Les deux'], ['1', 'Semestre 1'], ['2', 'Semestre 2']]} />}
            </div>
          </section>
          {packs.length > 0 && <section className="flex flex-col gap-4" aria-label="Packs"><h2 className={h2}>Tout en un pack</h2>{packs.map(b => <Pack key={b.p.id} product={b.p} byId={byId} />)}</section>}
          <div className="lg:columns-2 lg:gap-12">{books.map(([name, list]) => (
            <section key={name} className="pb-7 lg:break-inside-avoid-column"><h2 className={`${h2} mb-2`}>{name}</h2>{list.map(b => <BookRow key={b.p.id} product={b.p} sub={moreThan(b)} />)}</section>
          ))}</div>
          {!packs.length && !books.length && <p className="text-[18px] font-extrabold">Rien avec ces choix.</p>}
        </>
      )}
    </div>
  );
}
