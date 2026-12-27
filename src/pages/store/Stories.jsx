import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Headphones, X } from 'lucide-react';
import CachedImage from '../../components/CachedImage';
import Dot from '../../components/Dot';
import ProductGrid from '../../components/store/ProductGrid';
import { Skeleton } from '../../components/Skeleton';
import { out, primary } from '../../components/store/ui';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import { useShopTree } from '../../hooks/useShopTree';
import { useStories } from '../../hooks/useStories';
import { buildWhatsAppLink } from '../../lib/contact';
import { formatPrice } from '../../lib/pricing';
import { readRoman } from '../../lib/romans';
import { sortForShop } from '../../lib/shop';
import { AGES, inAge, isKidsShelf, langAge, LANGS, readSeries } from '../../lib/stories';

const h2 = 'text-[22px] lg:text-[28px] font-black leading-tight';
const chip = on => `press min-h-12 px-3.5 lg:px-5 rounded-2xl border-2 text-[16px] lg:text-[17px] font-extrabold ${on ? 'border-blue bg-[#0D47A1] text-white' : 'border-[#C9D5E8] bg-white'}`;
const short = n => formatPrice(n).replace(',00', '');

const Night = props => (
  <svg viewBox="0 0 126 120" aria-hidden="true" {...props}>
    <circle cx="63" cy="58" r="54" fill="#14213D" /><path d="M78 20a20 20 0 1 0 14 32 17 17 0 0 1-14-32z" fill="#FFC107" />
    <circle cx="34" cy="34" r="3" fill="#fff" /><circle cx="48" cy="20" r="2.4" fill="#fff" /><circle cx="26" cy="54" r="2.4" fill="#fff" />
    <path d="M14 74c18-8 38-6 49 4 11-10 31-12 49-4v32c-18-8-38-6-49 4-11-10-31-12-49-4z" fill="#fff" stroke="#0D47A1" strokeWidth="4" strokeLinejoin="round" /><path d="M63 78v32" stroke="#0D47A1" strokeWidth="4" />
  </svg>
);

export default function Stories() {
  usePage('Histoires');
  const [params, setParams] = useSearchParams();
  const age = params.get('age') || '';
  const lang = params.get('langue') || '';
  const set = (key, value) => { const q = new URLSearchParams(window.location.search); if (value) q.set(key, value); else q.delete(key); setParams(q, { replace: true, preventScrollReset: true }); };
  const { list, loading } = useStories();
  const { products } = useProducts();
  const { tree, loading: loadingProducts } = useShopTree();

  const all = useMemo(() => list.filter(s => s.isVisible !== false).map(s => readSeries(s, products)).filter(r => r.titles.length), [list, products]);
  const singles = useMemo(() => sortForShop(tree.flatMap(c => c.children).find(isKidsShelf)?.products.filter(p => !p.story) || []).map(p => ({ p, lang: readRoman(p).lang })), [tree]);
  const langs = LANGS.filter(l => all.some(r => r.s.language === l) || singles.some(x => x.lang === l));
  // A collection stays when one of its titles is for this age.
  const shown = all.filter(r => (!lang || r.s.language === lang) && (!age || r.titles.some(t => inAge(t.ages, age)))).sort((a, b) => !a.left - !b.left);
  const others = age ? [] : singles.filter(x => !lang || x.lang === lang).map(x => x.p);
  const wish = ['Bonjour, je cherche des histoires pour enfant.', `Âge : ${age ? `${age} ans` : ''}`, `Langue : ${lang}`, 'Budget : '].join('\n');

  return (
    <div className="px-4 lg:px-0 pt-4 lg:pt-7 pb-4 flex flex-col gap-8 lg:gap-14">
      <section>
        <div className="flex items-center justify-between gap-3">
          <div><h1 className="text-[31px] lg:text-[54px] font-black leading-[1.05] tracking-tight">L'histoire de ce soir<Dot /></h1><p className="mt-2 text-[17px] lg:text-[20px] font-semibold leading-snug text-txt-2">Vous savez ce que votre enfant va lire.</p></div>
          <Night className="w-[108px] lg:w-[210px] shrink-0" />
        </div>
        <h2 className={`${h2} mt-6 mb-3`}>Quel âge a votre enfant ?</h2>
        <div role="group" aria-label="Âge" className="grid grid-cols-3 gap-2.5 lg:max-w-[620px]">{AGES.map(([key, text]) => (
          <button key={key} onClick={() => set('age', age === key ? '' : key)} aria-pressed={age === key} aria-label={`${key} ans, ${text}`} className={`press min-w-0 min-h-[88px] rounded-[18px] px-1 py-3 text-center ${age === key ? 'bg-[#FFC107]' : 'bg-blue-light'}`}><b className={`block text-[27px] lg:text-[32px] font-black leading-none ${age === key ? '' : 'text-blue'}`}>{key}</b><span className="mt-2 block text-[15px] max-[350px]:text-[14px] lg:text-[17px] font-extrabold leading-tight">{text}</span></button>
        ))}</div>
        {langs.length > 1 && <div role="group" aria-label="Langue" className="mt-3 flex flex-wrap gap-2"><button onClick={() => set('langue', '')} aria-pressed={!lang} className={chip(!lang)}>Tout</button>{langs.map(l => <button key={l} onClick={() => set('langue', lang === l ? '' : l)} aria-pressed={lang === l} className={chip(lang === l)}>{l}</button>)}</div>}
      </section>

      {(loading || loadingProducts) && !all.length ? <div className="flex flex-col gap-4">{[0, 1, 2].map(i => <Skeleton key={i} className="h-[138px] !rounded-[18px]" />)}</div> : <>
        {(shown.length > 0 || all.length > 0) && <section aria-live="polite">
          <div className="min-h-11 mb-1 flex items-center justify-between gap-3"><h2 className={h2}>Les collections</h2>{(age || lang) && <button onClick={() => setParams({}, { replace: true, preventScrollReset: true })} className="press min-h-11 flex items-center gap-1 text-[16px] font-extrabold text-blue"><X size={19} strokeWidth={3} /> Effacer</button>}</div>
          {!shown.length && <p className="text-[18px] font-bold leading-snug">Rien ici pour le moment. Demandez-nous, on cherche pour vous.</p>}
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">{shown.map(r => (
            <Link key={r.s.id} to={`/histoires/${r.s.id}${age ? `?age=${age}` : ''}`} className="press flex items-center gap-4 py-4 border-t border-bord">
              <span className="w-[98px] h-[132px] shrink-0 grid place-items-center">{r.s.image ? <CachedImage src={r.s.image} alt="" className="max-w-full max-h-full object-contain rounded-lg" /> : <span className="w-full h-full rounded-xl bg-[#0D47A1] text-white grid place-items-center p-2 text-center text-[14px] font-black leading-tight overflow-hidden"><bdi>{r.s.name}</bdi></span>}</span>
              <span className="flex-1 min-w-0 flex flex-col items-start gap-1"><b className="text-[19px] lg:text-[21px] font-black leading-tight"><bdi>{r.s.name}</bdi></b><span className="text-[15px] font-semibold text-txt-2">{langAge(r.s, r.ages)}</span>{r.s.audio && <span className="mt-0.5 h-8 px-2.5 rounded-[10px] bg-[#FFF1C2] text-[15px] font-extrabold flex items-center gap-1.5"><Headphones size={17} /> Avec audio</span>}
                <span className="mt-1 text-[20px] font-black">{r.varies && <small className="text-[15px] font-bold text-txt-2">Dès </small>}{short(r.price)} <small className="text-[15px] font-bold text-txt-2">le livre</small></span>{!r.left ? <span className="text-[15px] font-extrabold text-danger">Épuisé</span> : r.pack?.stock > 0 && <span className="text-[15px] font-extrabold text-blue">Pack complet : {short(r.pack.price)}</span>}</span>
              <ChevronRight size={22} className="text-blue shrink-0" />
            </Link>
          ))}</div>
        </section>}
        {others.length > 0 && <section><h2 className={`${h2} mb-4`}>{all.length ? 'Autres histoires' : 'Les histoires'}</h2><ProductGrid products={others} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-3 gap-y-6 lg:gap-x-5" /></section>}
      </>}

      <section className="rounded-[22px] lg:rounded-[28px] bg-[#0D47A1] text-white p-5 lg:p-12 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-12">
        <div className="flex-1"><h2 className="text-[25px] lg:text-[36px] font-black leading-[1.1]">On choisit pour vous</h2><p className="mt-2 text-[17px] lg:text-[19px] font-semibold leading-snug text-[#DCE8FA]">Dites-nous l'âge, la langue et le budget. On vous prépare quelques histoires, aussi pour offrir.</p></div>
        <a href={buildWhatsAppLink(wish)} {...out} className={primary}>Demander sur WhatsApp</a>
      </section>
    </div>
  );
}
