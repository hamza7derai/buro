import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import ProductGrid, { GridSkeleton } from '../../components/store/ProductGrid';
import FilterPanel, { FilterSection } from '../../components/store/FilterPanel';
import { useShopTree } from '../../hooks/useShopTree';
import { getPrice, isPromoActive } from '../../lib/pricing';
import { genreKey } from '../../lib/bookMeta';
import { findIn, isSoldOut, linkTo, readName, sortForShop } from '../../lib/shop';
import Dot from '../../components/Dot';

const STEP = 40;
const PRICES = { lt10: ['Moins de 10 DH', 0, 10], '10-50': ['10 à 50 DH', 10, 50], '50-100': ['50 à 100 DH', 50, 100], gt100: ['Plus de 100 DH', 100, Infinity] };
const SORTS = { '': 'Par nom', asc: 'Moins cher', desc: 'Plus cher', new: 'Nouveautés' };
const one = v => (v ? [v] : []);

// What each filter reads on a product. A filter is shown only when the products
// of the page give at least two choices.
const READ = {
  marque: ['Marque', p => one(!p.isBook && p.brand)],
  auteur: ['Auteur', p => one(p.bookInfo?.author)],
  editeur: ['Éditeur', p => one(p.bookInfo?.publisher)],
  genre: ['Genre', p => (p.bookInfo?.genres?.length ? p.bookInfo.genres : one(genreKey(p.bookInfo?.genre)))],
  langue: ['Langue', p => one(p.bookInfo?.language)],
  tag: ['Mots-clés', p => p.tags || []],
};
const pill = on => `press h-[46px] px-3 rounded-[13px] border-2 text-[15px] lg:text-[16px] font-extrabold whitespace-nowrap ${on ? 'bg-[#0D47A1] border-[#0D47A1] text-white' : 'bg-white border-[#D3DEEE]'}`;

export default function CategoryDetail() {
  const { slug } = useParams();
  const { tree, loading } = useShopTree();
  // Everything chosen is in the address, so "back" and a shared link show the same page.
  const [params, setParams] = useSearchParams();
  const [panel, setPanel] = useState(false);
  const strip = useRef(null);
  const get = k => params.get(k) || '';
  const set = (k, v) => setParams(p => { if (v) p.set(k, v); else p.delete(k); if (k !== 'n') p.delete('n'); return p; }, { replace: true });

  const cat = tree.find(c => (c.slug || c.id) === slug);
  const sub = cat && findIn(cat.children, get('sub'));
  const type = sub && findIn(sub.children, get('type'));
  // The titles of the story collections are on /histoires, one by one they would hide the rest.
  const place = useMemo(() => { const at = type || sub || cat; return at && { ...at, products: at.products.filter(p => !p.story) }; }, [type, sub, cat]);
  const wide = sub ? sub.products : cat?.products;

  const facts = useMemo(() => new Map((place?.products || []).map(p => [p.id, readName(p)])), [place]);
  const formats = [...new Set([...facts.values()].map(f => f.format).filter(Boolean))].sort();
  const rulings = sub && !sub.children.length ? [...new Set([...facts.values()].map(f => f.ruling).filter(Boolean))].sort() : [];

  const chosen = Object.keys(READ).filter(get);
  const list = useMemo(() => {
    const range = PRICES[params.get('prix')];
    return sortForShop((place?.products || []).filter(p => {
      const f = facts.get(p.id);
      const { price } = getPrice(p);
      return (!params.get('format') || f?.format === params.get('format')) && (!params.get('carreaux') || f?.ruling === params.get('carreaux'))
        && Object.keys(READ).every(k => !params.get(k) || READ[k][1](p).includes(params.get(k)))
        && (!range || (price >= range[1] && price < range[2]))
        && (!params.get('promo') || isPromoActive(p.promo)) && (!params.get('dispo') || !isSoldOut(p));
    }), params.get('tri') || '');
  }, [place, facts, params]);
  const shown = Number(get('n')) || STEP;

  const options = k => {
    const n = new Map();
    (place?.products || []).forEach(p => new Set(READ[k][1](p)).forEach(v => n.set(v, (n.get(v) || 0) + 1)));
    return [...n].sort((a, b) => (k === 'tag' ? b[1] - a[1] : a[0].localeCompare(b[0], 'fr'))).slice(0, k === 'tag' ? 20 : 200);
  };
  const extra = [...chosen.map(k => [k, get(k)]), ...one(PRICES[get('prix')] && ['prix', PRICES[get('prix')][0]]), ...one(get('promo') && ['promo', 'En promotion']), ...one(get('dispo') && ['dispo', 'Disponible'])];
  const clear = () => setParams(p => { [...Object.keys(READ), 'prix', 'promo', 'dispo', 'n'].forEach(k => p.delete(k)); return p; }, { replace: true });

  useEffect(() => { strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [sub?.id, cat?.id]);

  if (!loading && !cat) {
    return (
      <div className="px-4 lg:px-0 py-12 flex flex-col items-start gap-4">
        <h1 className="text-[28px] font-black leading-tight">Cette catégorie est vide pour le moment.</h1>
        <Link to="/categories" className="press h-[52px] px-6 rounded-[14px] bg-[#FFC107] text-[17px] font-black flex items-center">Voir les catégories</Link>
      </div>
    );
  }

  const stripLink = (on, to, label, key) => <Link key={key} to={to} aria-current={on ? 'page' : undefined} className={`press shrink-0 h-11 rounded-[13px] flex items-center text-[16px] whitespace-nowrap ${on ? 'px-4 bg-white text-blue font-black' : 'px-3 text-white font-bold'}`}>{label}</Link>;
  const tab = 'flex items-center min-h-[46px] text-[16px]';

  return (
    <>
      {/* Phone: the subcategories, under the top bar */}
      <nav ref={strip} aria-label="Sous-catégories" className="lg:hidden bg-[#0D47A1] rounded-b-[22px] px-4 pb-3.5 pt-0.5 flex gap-1 overflow-x-auto scrollbar-hide min-h-[60px]">
        {cat?.children.length > 0 && stripLink(!sub, linkTo(cat), 'Tout', 'all')}
        {cat?.children.map(s => stripLink(sub?.id === s.id, linkTo(cat, s), s.name, s.id))}
      </nav>

      <div className="px-4 lg:px-0 pt-5 lg:pt-8 flex gap-10">
        {/* Computer: the same, on the side, opened on the current one */}
        {cat?.children.length > 0 && (
          <nav aria-label="Sous-catégories" className="hidden lg:block w-[252px] shrink-0 font-bold">
            <Link to={linkTo(cat)} aria-current={!sub ? 'page' : undefined} className={`${tab} px-5 rounded-2xl ${!sub ? 'bg-blue-light text-blue font-black' : 'hover:text-blue'}`}>Tout</Link>
            {cat.children.map(s => (
              <div key={s.id} className={sub?.id === s.id ? 'rounded-[18px] bg-blue-light p-2 my-1' : ''}>
                <Link to={linkTo(cat, s)} aria-current={sub?.id === s.id && !type ? 'page' : undefined} className={`${tab} ${sub?.id === s.id ? 'px-3 text-blue font-black' : 'px-5 hover:text-blue'}`}>{s.name}</Link>
                {sub?.id === s.id && s.children.map(t => <Link key={t.id} to={linkTo(cat, s, t)} aria-current={type?.id === t.id ? 'page' : undefined} className={`flex items-center min-h-11 px-3 rounded-xl text-[16px] font-extrabold ${type?.id === t.id ? 'bg-[#0D47A1] text-white' : 'hover:text-blue'}`}>{t.name}</Link>)}
              </div>
            ))}
          </nav>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between lg:justify-start gap-3.5">
            <h1 className="text-[30px] lg:text-[40px] font-black leading-tight">{(sub || cat)?.name || ' '}<Dot /></h1>
            <span aria-live="polite" className="shrink-0 text-[15px] lg:text-[17px] font-bold text-txt-2">{cat && `${list.length} article${list.length > 1 ? 's' : ''}`}</span>
          </div>

          <div className="mt-3.5 flex flex-col gap-2.5">
            {sub?.children.length > 0 && (
              <div role="group" aria-label="Type" className="lg:hidden flex flex-wrap gap-2">
                <button aria-pressed={!type} onClick={() => set('type', '')} className={pill(!type)}>Tous</button>
                {sub.children.map(t => <button key={t.id} aria-pressed={type?.id === t.id} onClick={() => set('type', t.slug || t.id)} className={pill(type?.id === t.id)}>{t.name}</button>)}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {rulings.length > 1 && rulings.map(r => <button key={r} aria-pressed={get('carreaux') === r} onClick={() => set('carreaux', get('carreaux') === r ? '' : r)} className={pill(get('carreaux') === r)}>{r}</button>)}
              {sub && formats.length > 1 && formats.map(f => <button key={f} aria-label={`Format ${f}`} aria-pressed={get('format') === f} onClick={() => set('format', get('format') === f ? '' : f)} className={`${pill(get('format') === f)} min-w-[54px]`}>{f}</button>)}
              <span className="hidden lg:block flex-1" />
              {wide?.length > 6 && <button onClick={() => setPanel(true)} className={`${pill(false)} flex items-center gap-2`}><SlidersHorizontal size={18} /> Filtres{extra.length > 0 && ` (${extra.length})`}</button>}
              {wide?.length > 6 && <select value={get('tri')} onChange={e => set('tri', e.target.value)} aria-label="Trier" className={`${pill(false)} hidden lg:block pr-2 outline-none`}>{Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
            </div>
            {extra.length > 0 && <div className="flex flex-wrap gap-2">{extra.map(([k, l]) => <button key={k} onClick={() => set(k, '')} aria-label={`Enlever ${l}`} className="press min-h-10 pl-3.5 pr-2.5 rounded-full bg-blue-light text-blue text-[15px] font-extrabold flex items-center gap-1.5"><bdi>{l}</bdi><X size={17} /></button>)}</div>}
          </div>

          <div className="mt-5 lg:mt-6">
            {loading && !cat ? <GridSkeleton /> : list.length ? <ProductGrid products={list.slice(0, shown)} /> : <p className="py-10 text-[17px] font-bold text-txt-2">Aucun article avec ces choix. <button onClick={() => setParams(sub ? { sub: get('sub') } : {}, { replace: true })} className="text-blue font-extrabold underline">Tout afficher</button></p>}
            {list.length > shown && <button onClick={() => set('n', String(shown + STEP))} className="press block mx-auto mt-8 h-[52px] px-7 rounded-[14px] border-2 border-blue text-blue text-[17px] font-extrabold">Voir plus</button>}
          </div>
        </div>
      </div>

      <FilterPanel open={panel} onClose={() => setPanel(false)} onReset={clear} resultCount={list.length} resultLabel={`article${list.length > 1 ? 's' : ''}`}>
        <div className="lg:hidden"><FilterSection title="Trier"><Choices items={Object.entries(SORTS)} value={get('tri')} onPick={v => set('tri', v)} /></FilterSection></div>
        <Check on={!!get('dispo')} onClick={() => set('dispo', get('dispo') ? '' : '1')} label="Disponible seulement" />
        <Check on={!!get('promo')} onClick={() => set('promo', get('promo') ? '' : '1')} label="En promotion seulement" />
        <FilterSection title="Prix"><Choices items={Object.entries(PRICES).map(([v, [l]]) => [v, l])} value={get('prix')} onPick={v => set('prix', v)} /></FilterSection>
        {Object.keys(READ).map(k => {
          const items = options(k);
          return items.length > 1 || get(k) ? <FilterSection key={k} title={READ[k][0]}><Choices items={items.map(([v, n]) => [v, v, n])} value={get(k)} onPick={v => set(k, v)} /></FilterSection> : null;
        })}
      </FilterPanel>
    </>
  );
}

const Check = ({ on, onClick, label }) => <label className="flex items-center gap-3 min-h-11 text-[16px] font-extrabold cursor-pointer"><input type="checkbox" checked={on} onChange={onClick} className="w-5 h-5 accent-[#0D47A1]" />{label}</label>;
const Choices = ({ items, value, onPick }) => (
  <div className="flex flex-wrap gap-2">{items.map(([v, l, n]) => <button key={v} aria-pressed={value === v} onClick={() => onPick(value === v ? '' : v)} className={`press min-h-11 px-3.5 rounded-xl text-[15px] font-extrabold ${value === v ? 'bg-[#0D47A1] text-white' : 'bg-surface-2'}`}><bdi>{l}</bdi>{n && <span className={value === v ? '' : 'text-txt-2'}> {n}</span>}</button>)}</div>
);
