import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, X } from 'lucide-react';
import { usePage } from '../../hooks/usePage';
import { useShopTree } from '../../hooks/useShopTree';
import Cover from '../../components/store/Cover';
import Dot from '../../components/Dot';
import PhotoTag from '../../components/store/PhotoTag';
import RomanCard, { OldPrice, romanLink, romanPrice } from '../../components/store/RomanCard';
import { Skeleton } from '../../components/Skeleton';
import { primary } from '../../components/store/ui';
import { searchShop } from '../../lib/shop';
import { allSeries, byAuthor, LANGS, ROMAN_GENRES, romansShelf, sortRomans } from '../../lib/romans';

const h2 = 'text-[22px] lg:text-[28px] font-black leading-tight';
const grid = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-3 gap-y-6 lg:gap-x-5';
const chip = on => `press min-h-12 px-3.5 lg:px-5 rounded-2xl border-2 text-[16px] lg:text-[17px] font-extrabold ${on ? 'border-blue bg-[#0D47A1] text-white' : 'border-[#C9D5E8] bg-white'}`;

const GENRES = {
  Horreur: ['#14213D', <path key="a" d="M20 60V34a20 20 0 0 1 40 0v26l-7-6-6 6-7-6-7 6-6-6zM33 32a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM47 32a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="#fff" fillRule="evenodd" />],
  Romance: ['#A3271F', <path key="a" d="M40 60C16 44 20 24 32 24c5 0 8 4 8 7 0-3 3-7 8-7 12 0 16 20-8 36z" fill="#FFC107" />],
  Crime: ['#0D47A1', <g key="a" fill="none" strokeLinecap="round"><circle cx="36" cy="36" r="14" stroke="#fff" strokeWidth="6" /><path d="M47 47l14 14" stroke="#FFC107" strokeWidth="8" /></g>],
  Fantastique: ['#4B2E83', <path key="a" d="M40 16l6 16 17 1-13 11 4 17-14-9-14 9 4-17-13-11 17-1z" fill="#FFC107" />],
  'Science-fiction': ['#1B5E46', <g key="a"><circle cx="40" cy="40" r="14" fill="#fff" /><ellipse cx="40" cy="40" rx="28" ry="8" fill="none" stroke="#FFC107" strokeWidth="5" transform="rotate(-20 40 40)" /></g>],
  Historique: ['#7A5000', <g key="a"><path d="M22 62V34M34 62V34M46 62V34M58 62V34" stroke="#fff" strokeWidth="6" /><path d="M16 32l24-14 24 14zM16 60h48v6H16z" fill="#FFC107" /></g>],
  'Développement personnel': ['#0B6B74', <g key="a"><path d="M40 62V36" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d="M40 40c0-13-8-19-21-19 0 13 8 19 21 19z" fill="#fff" /><path d="M40 47c0-12 8-18 21-18 0 12-8 18-21 18z" fill="#FFC107" /></g>],
  Philosophie: ['#8C2F5E', <g key="a"><path d="M40 16a18 18 0 0 0-10 33c2 2 3 4 3 6h14c0-2 1-4 3-6a18 18 0 0 0-10-33z" fill="#FFC107" /><path d="M34 60h12M36 67h8" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></g>],
};
const OTHER = ['#3D4C66', <path key="a" d="M18 24c8-3 16-1 22 4 6-5 14-7 22-4v34c-8-3-16-1-22 4-6-5-14-7-22-4z" fill="#fff" />];

// On a phone two tiles share a row. A long word needs the whole row, and so does
// the last tile when it would stand alone.
const LG_COLS = { 1: 'lg:grid-cols-3', 2: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' };
const isLong = g => g.split(/\s/).some(w => w.length > 11);
function tilesOf(genres) {
  const short = genres.filter(g => !isLong(g));
  return [...short.map((g, i) => [g, i === short.length - 1 && i % 2 === 0]), ...genres.filter(isLong).map(g => [g, true])];
}

export const Books = props => (
  <svg viewBox="0 0 126 112" aria-hidden="true" {...props}>
    <circle cx="66" cy="56" r="52" fill="#FFC107" />
    <rect x="28" y="56" width="78" height="16" rx="4" fill="#14213D" /><rect x="20" y="74" width="78" height="16" rx="4" fill="#0D47A1" /><rect x="18" y="92" width="88" height="16" rx="4" fill="#5C8DE0" />
    <path d="M40 52V20c10-4 20-2 26 4 6-6 16-8 26-4v32c-10-4-20-2-26 4-6-6-16-8-26-4z" fill="#fff" stroke="#14213D" strokeWidth="3" strokeLinejoin="round" /><path d="M66 24v32" stroke="#14213D" strokeWidth="3" />
  </svg>
);

function Ask({ title = '' }) {
  return (
    <section className="rounded-[22px] lg:rounded-[28px] bg-[#0D47A1] text-white p-5 lg:p-12 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-12">
      <div className="flex-1"><h2 className="text-[25px] lg:text-[36px] font-black leading-[1.1]">Vous ne trouvez pas votre roman ?</h2><p className="mt-2 text-[17px] lg:text-[19px] font-semibold leading-snug text-[#DCE8FA]">Donnez-nous le titre, ou une photo de la couverture. On le cherche pour vous.</p></div>
      <Link to={`/romans/demande${title ? `?titre=${encodeURIComponent(title)}` : ''}`} className={primary}>Demander un roman</Link>
    </section>
  );
}

export default function Romans() {
  usePage('Romans', { search: false });
  const { tree, loading } = useShopTree();
  const [params, setParams] = useSearchParams();
  const [more, setMore] = useState(false);
  const [text, setText] = useState(params.get('q') || '');
  const lang = params.get('langue') || '';
  const genre = params.get('genre') || '';
  const author = params.get('auteur') || '';
  const books = useMemo(() => romansShelf(tree)?.books || [], [tree]);
  // From the address itself: two quick changes must not lose the first one.
  const set = (key, value) => {
    const q = new URLSearchParams(window.location.search);
    if (value) q.set(key, value); else q.delete(key);
    if (key === 'q') { q.delete('genre'); q.delete('auteur'); } // a search looks everywhere
    setParams(q, { replace: true, preventScrollReset: true });
  };

  const langs = LANGS.filter(([k]) => books.some(x => x.lang === k));
  const inLang = books.filter(x => !lang || x.lang === lang);
  const names = [...new Set(inLang.flatMap(x => x.genres))];
  const genres = [...ROMAN_GENRES.filter(g => names.includes(g)), ...names.filter(g => !ROMAN_GENRES.includes(g)).sort()];
  const picks = inLang.filter(x => x.pick);
  const series = allSeries(inLang);
  const query = text.trim();
  const chosen = !!(query || genre || author);
  const found = useMemo(() => {
    let list = books.filter(x => (!lang || x.lang === lang) && (!genre || x.genres.includes(genre)));
    if (author) list = byAuthor(list, author);
    if (!query) return sortRomans(list);
    const ids = searchShop(query, list.map(x => ({ ...x.p, tags: [...(x.p.tags || []), x.author, x.series] })), () => '').map(p => p.id);
    return ids.map(id => list.find(x => x.p.id === id));
  }, [books, lang, genre, author, query]);
  const clear = () => { setText(''); setParams(lang ? { langue: lang } : {}, { replace: true, preventScrollReset: true }); };

  return (
    <div className="px-4 lg:px-0 pt-4 lg:pt-7 pb-4 flex flex-col gap-8 lg:gap-14">
      <section>
        <div className="flex items-center justify-between gap-3">
          <div><h1 className="text-[31px] lg:text-[54px] font-black leading-[1.05] tracking-tight">Votre prochain roman<Dot /></h1><p className="mt-2 text-[17px] lg:text-[20px] font-semibold text-txt-2">On l'a, ou on vous le trouve.</p></div>
          <Books className="w-[118px] lg:w-[230px] shrink-0" />
        </div>
        <label className="relative mt-4 block lg:max-w-[620px]"><Search size={22} strokeWidth={2.4} className="absolute left-4 top-1/2 -translate-y-1/2 text-blue" /><input type="search" dir="auto" value={text} onChange={e => { setText(e.target.value); set('q', e.target.value.trim()); }} placeholder="Titre ou auteur" aria-label="Titre ou auteur" className="h-14 w-full rounded-2xl border-2 border-[#C9D5E8] pl-12 pr-4 text-[18px] font-bold placeholder:font-semibold placeholder:text-txt-2 outline-none focus:border-blue" /></label>
        {langs.length > 1 && <div role="group" aria-label="Langue" className="mt-3 flex flex-wrap gap-2"><button onClick={() => set('langue', '')} aria-pressed={!lang} className={chip(!lang)}>Tout</button>{langs.map(([k, name]) => <button key={k} onClick={() => set('langue', lang === k ? '' : k)} aria-pressed={lang === k} aria-label={k} className={chip(lang === k)}>{name}</button>)}</div>}
      </section>

      {loading && !books.length ? <div className={grid}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="aspect-[3/4] !rounded-[18px]" />)}</div> : chosen ? (
        <section aria-live="polite">
          <div className="mb-4 min-h-11 flex items-center justify-between gap-3"><h2 className={h2}>{author ? <bdi>{author}</bdi> : genre || `${found.length} ${found.length > 1 ? 'romans' : 'roman'}`}</h2><button onClick={clear} className="press min-h-11 flex items-center gap-1 text-[16px] font-extrabold text-blue"><X size={19} strokeWidth={3} /> Effacer</button></div>
          {found.length ? <div className={grid}>{found.map(x => <RomanCard key={x.p.id} book={x} />)}</div> : <p className="text-[18px] font-bold leading-snug">{query ? "On ne l'a pas encore, mais on peut le chercher pour vous." : 'Rien ici pour le moment.'}</p>}
        </section>
      ) : (
        <>
          {picks.length > 0 && <section>
            <h2 className={`${h2} mb-3`}>Nos coups de cœur</h2>
            <div className={`flex gap-3 ${picks.length > 1 ? 'overflow-x-auto scrollbar-hide snap-x -mx-4 px-4 lg:mx-0 lg:px-0' : ''}`}>{picks.map(x => (
              <Link key={x.p.id} to={romanLink(x.p)} className={`press snap-center shrink-0 bg-blue-light rounded-[20px] p-3.5 flex gap-3.5 ${picks.length > 1 ? 'w-[318px] lg:w-[400px]' : 'w-full lg:w-[480px]'}`}>
                <span className="relative w-[132px] shrink-0 self-start"><Cover book={x} className="w-full !border-0" /><PhotoTag product={x.p} /></span>
                <span className="flex-1 min-w-0 flex flex-col"><b className="text-[18px] font-black leading-tight text-left" dir="auto">{x.title}</b><span className="text-[14px] font-semibold text-txt-2 text-left" dir="auto">{x.author}</span><span className="mt-2 text-[16px] font-bold leading-snug line-clamp-4 text-left" dir="auto">{x.pick}</span><b className="mt-auto pt-2 text-[19px] font-black">{romanPrice(x.p)}<OldPrice p={x.p} className="ml-2" /></b></span>
              </Link>
            ))}</div>
          </section>}

          {genres.length > 0 && <section>
            <h2 className={`${h2} mb-3`}>Une envie de...</h2>
            <div className={`grid grid-cols-2 ${LG_COLS[genres.length] || 'lg:grid-cols-3'} gap-2.5 lg:gap-3.5`}>{tilesOf(genres).map(([g, wide]) => {
              const [color, art] = GENRES[g] || OTHER;
              return <button key={g} onClick={() => { set('genre', g); window.scrollTo?.(0, 0); }} className={`press min-w-0 min-h-[84px] lg:min-h-[104px] rounded-[18px] px-3 max-[350px]:px-2.5 lg:px-4 flex items-center gap-2 lg:gap-3 text-white text-left ${wide ? 'col-span-2 lg:col-span-1' : ''}`} style={{ background: color }}><svg viewBox="12 12 56 56" aria-hidden="true" className="w-[31px] h-[31px] max-[350px]:w-6 max-[350px]:h-6 lg:w-10 lg:h-10 shrink-0">{art}</svg><b className="min-w-0 text-[16px] max-[350px]:text-[14px] lg:text-[18px] font-black leading-tight">{g}</b></button>;
            })}</div>
          </section>}

          {series.length > 0 && <section>
            <h2 className={`${h2} mb-2`}>Les séries</h2>
            <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">{(more ? series : series.slice(0, 4)).map(s => (
              <Link key={s[0].p.id} to={romanLink(s[0].p)} className="press flex items-center gap-4 py-3.5 border-t border-bord">
                <span className="flex shrink-0">{s.slice(0, 3).map((x, i) => <Cover key={x.p.id} book={x} small className={`w-[56px] !rounded-xl ${i ? 'ml-1.5' : ''}`} />)}</span>
                <span className="flex-1 min-w-0"><b className="block text-[18px] font-black leading-tight text-left" dir="auto">{s[0].series}</b><span className="block text-[15px] font-semibold text-txt-2 text-left" dir="auto">{s[0].author}</span><span className="text-[15px] font-extrabold text-blue">{s.length} parties</span></span>
                <ChevronRight size={22} className="text-blue shrink-0" />
              </Link>
            ))}</div>
            {series.length > 4 && !more && <button onClick={() => setMore(true)} className="press min-h-12 text-[16px] font-extrabold text-blue">Voir les {series.length} séries</button>}
          </section>}

          {found.length > 0 && <section><h2 className={`${h2} mb-4`}>Tous les romans</h2><div className={grid}>{found.map(x => <RomanCard key={x.p.id} book={x} />)}</div></section>}
        </>
      )}
      <Ask title={query && !found.length ? query : ''} />
    </div>
  );
}
