import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, MessageCircle, Plus } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { usePage } from '../../hooks/usePage';
import { useShopTree } from '../../hooks/useShopTree';
import CachedImage from '../../components/CachedImage';
import Dot from '../../components/Dot';
import { Skeleton } from '../../components/Skeleton';
import ProductGrid from '../../components/store/ProductGrid';
import { AddButton, blueBtn, out } from '../../components/store/ui';
import { buildWhatsAppLink } from '../../lib/contact';
import { coranShelf, SIZES, sortCorans } from '../../lib/coran';
import { formatPrice, getPrice } from '../../lib/pricing';
import { hasPrice, isSoldOut, sortForShop } from '../../lib/shop';

const img = name => `${import.meta.env.BASE_URL}images/${name}`;
const title = 'text-[22px] lg:text-[28px] font-black leading-tight';
const grid = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-7 lg:gap-x-5';

// The book beside a phone (7 × 15 cm), both at the same scale.
function Scale({ w, h }) {
  return (
    <svg viewBox="0 0 38 36" className="w-full" aria-hidden="true">
      <rect x={(38 - w - 9) / 2} y={35.5 - h} width={w} height={h} rx=".8" fill="#0F4A38" />
      <rect x={(38 - w - 9) / 2 + w * 0.09} y={35.5 - h + w * 0.09} width={w * 0.82} height={h - w * 0.18} rx=".4" fill="none" stroke="#E0B84C" strokeWidth=".45" />
      <circle cx={(38 - w - 9) / 2 + w / 2} cy={35.5 - h / 2} r={w * 0.2} fill="none" stroke="#E0B84C" strokeWidth=".45" />
      <rect x={(38 - w - 9) / 2 + w + 2} y="20.5" width="7" height="15" rx="1.2" fill="#fff" stroke="#8A9AB5" strokeWidth=".6" />
    </svg>
  );
}

function CoranCard({ p, c }) {
  const { addToCart } = useCart();
  const { price } = getPrice(p);
  const gone = isSoldOut(p);
  const colors = p.hasVariants ? (p.variantOptions?.[p.variantTypes?.find(t => /coul/i.test(t))] || []).map(o => p.variantOptionColors?.[o]).filter(Boolean) : [];
  const to = `/produit/${p.path || p.slug || p.id}`;
  return (
    <article className="min-w-0 flex flex-col">
      <Link to={to} className="group flex flex-col">
        <span className="aspect-square rounded-[18px] border border-bord bg-white overflow-hidden grid place-items-center group-hover:border-[#9DB6DC]">
          {p.mainImage ? <CachedImage src={p.mainImage} alt="" className={`w-full h-full object-cover ${gone ? '!opacity-45' : ''}`} /> : <BookOpen size={36} className="text-txt-3" />}
        </span>
        <span className="mt-2.5 text-[17px] lg:text-[18px] font-black leading-tight">{c.title}</span>
        <span className="mt-1 text-[15px] font-bold text-txt-2 leading-snug">{c.facts.join(', ')}</span>
        {colors.length > 1 && <span role="img" aria-label={`${colors.length} couleurs`} className="mt-2 flex items-center gap-1.5">{colors.slice(0, 6).map((hex, i) => <span key={i} className="w-4 h-4 rounded-full border border-black/15" style={{ background: hex }} />)}</span>}
        <bdi className="mt-1 text-left text-[14px] font-semibold text-txt-2 leading-snug line-clamp-2">{p.name}</bdi>
      </Link>
      <div className="mt-auto pt-2 flex items-center justify-between gap-1 min-h-[58px]">
        <span className={`font-black whitespace-nowrap ${hasPrice(p) ? 'text-[20px] max-[350px]:text-[16px] lg:text-[22px]' : 'text-[15px] text-txt-2'}`}>{hasPrice(p) ? formatPrice(price) : 'Prix en boutique'}</span>
        {gone ? <span className="text-[15px] font-extrabold text-danger">Épuisé</span> : hasPrice(p) && (p.hasVariants
          ? <Link to={to} aria-label={`Choisir la couleur, ${[c.title, c.size].join(' ')}`} className="press w-[50px] h-[50px] shrink-0 rounded-[15px] grid place-items-center bg-[#FFC107] text-[#14213D]"><Plus size={25} strokeWidth={2.8} /></Link>
          : <AddButton name={[c.title, c.size].join(' ')} onAdd={() => addToCart(p)} />)}
      </div>
    </article>
  );
}

export default function Coran() {
  usePage('Coran', { search: false });
  const { tree, loading } = useShopTree();
  const [params, setParams] = useSearchParams();
  const size = params.get('taille') || '';
  const kind = params.get('lecture') || '';
  const type = params.get('type') || '';
  const shelf = useMemo(() => coranShelf(tree), [tree]);
  const all = useMemo(() => sortCorans(shelf?.corans || []), [shelf]);
  const kinds = ['Warsh', 'Hafs', 'Français'].filter(k => all.some(x => x.c.kind === k));
  const types = ['Tajwid', 'Normal'].filter(t => all.some(x => x.c.type === t));
  const inKind = x => (!kind || x.c.kind === kind) && (!type || x.c.type === type);
  const sizes = SIZES.map(([s, name]) => {
    const [w, h] = s.split('×').map(Number);
    const mine = all.filter(x => x.c.size === s);
    const here = mine.filter(x => inKind(x) && !x.c.part && hasPrice(x.p));
    return { s, name, w, h, any: mine.length > 0, n: mine.filter(inKind).length, least: here.length ? Math.min(...here.map(x => getPrice(x.p).price)) : 0 };
  }).filter(x => x.any);
  const shown = all.filter(x => inKind(x) && (!size || x.c.size === size));

  const set = (key, value) => setParams(old => { const q = new URLSearchParams(old); if (value) q.set(key, value); else q.delete(key); return q; }, { replace: true, preventScrollReset: true });
  const chip = on => `press min-h-12 px-5 rounded-2xl border-2 text-[17px] font-extrabold ${on ? 'border-blue bg-[#0D47A1] text-white' : 'border-[#C9D5E8] bg-white'}`;

  return (
    <div className="px-4 lg:px-0 pt-4 lg:pt-7 pb-4 flex flex-col gap-9 lg:gap-14">
      <section className="grid grid-cols-[1fr_1.05fr] gap-4 lg:gap-14 items-center">
        <img src={img('coran.jpg')} alt="Coran Warsh, couverture verte et dorée" width="1080" height="1160" className="order-2 w-full aspect-[3/4] lg:aspect-[1080/1000] object-cover rounded-[22px] lg:rounded-[28px]" />
        <div>
          <h1 className="text-[25px] sm:text-[36px] lg:text-[54px] font-black leading-[1.06] tracking-tight">Le Coran, dans la taille qu'il vous faut<Dot /></h1>
          <p className="mt-2.5 lg:mt-5 text-[16px] lg:text-[20px] font-semibold leading-snug text-txt-2 max-w-[34ch]">En lecture Warsh ou Hafs{kinds.includes('Français') && ', et en français'}. Du format de poche au très grand format.</p>
        </div>
      </section>

      {loading && !all.length ? <div className={grid}>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="aspect-[3/4] !rounded-[18px]" />)}</div> : !all.length ? (
        <a href={buildWhatsAppLink('Bonjour, je cherche un Coran.')} {...out} className={blueBtn}>Demander sur WhatsApp</a>
      ) : (
        <>
          <section className="flex flex-col gap-7">
            {kinds.length > 1 && <div>
              <h2 className={title}>Quelle lecture ?</h2>
              <p className="mt-1 text-[16px] font-semibold text-txt-2">Au Maroc, on lit en Warsh.</p>
              <div role="group" aria-label="Lecture" className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => set('lecture', '')} aria-pressed={!kind} className={chip(!kind)}>Toutes</button>
                {kinds.map(k => <button key={k} onClick={() => set('lecture', kind === k ? '' : k)} aria-pressed={kind === k} className={chip(kind === k)}>{k}</button>)}
              </div>
            </div>}
            {types.length > 1 && <div>
              <h2 className={title}>Tajwid ou normal ?</h2>
              <p className="mt-1 text-[16px] font-semibold text-txt-2">Tajwid : des couleurs montrent comment lire. Normal : sans ces couleurs.</p>
              <div role="group" aria-label="Tajwid ou normal" className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => set('type', '')} aria-pressed={!type} className={chip(!type)}>Les deux</button>
                {types.map(t => <button key={t} onClick={() => set('type', type === t ? '' : t)} aria-pressed={type === t} className={chip(type === t)}>{t}</button>)}
              </div>
            </div>}
            {sizes.length > 1 && <div>
              <h2 className={title}>Quelle taille ?</h2>
              <p className="mt-1 text-[16px] font-semibold text-txt-2">Dessinées à côté d'un téléphone.</p>
              <div role="group" aria-label="Taille" className="mt-3 grid grid-cols-3 lg:grid-cols-6 gap-2 lg:gap-3">
                {sizes.map(x => (
                  <button key={x.s} disabled={!x.n} onClick={() => set('taille', size === x.s ? '' : x.s)} aria-pressed={size === x.s} className={`press min-w-0 rounded-[18px] border-[3px] px-1.5 pt-2.5 pb-3 bg-blue-light text-center disabled:opacity-40 ${size === x.s ? 'border-blue' : 'border-transparent'}`}>
                    <span className="block px-1.5 lg:px-3"><Scale w={x.w} h={x.h} /></span>
                    <span className="block mt-2 text-[16px] lg:text-[17px] font-black leading-tight">{x.name}</span>
                    <span className="block text-[14px] lg:text-[15px] font-bold text-txt-2">{x.s} cm</span>
                    {x.least > 0 && <span className="block mt-0.5 text-[14px] lg:text-[15px] font-extrabold text-blue">dès {formatPrice(x.least).replace(',00', '')}</span>}
                  </button>
                ))}
              </div>
            </div>}
          </section>

          <section aria-live="polite">
            <div className="mb-4 min-h-11 flex items-center justify-between gap-3">
              <h2 className={title}>{shown.length} {shown.length > 1 ? 'modèles' : 'modèle'}{size && ` en ${size}`}</h2>
              {(size || kind || type) && <button onClick={() => setParams({}, { replace: true, preventScrollReset: true })} className="press min-h-11 text-[16px] font-extrabold text-blue underline">Tout voir</button>}
            </div>
            {shown.length ? <div className={grid}>{shown.map(x => <CoranCard key={x.p.id} {...x} />)}</div>
              : <p className="text-[17px] font-bold text-txt-2">Pas de modèle avec ces choix.</p>}
          </section>
        </>
      )}

      {(!all.length || all.some(x => x.c.tajwid)) && <section className="grid lg:grid-cols-2 gap-4 lg:gap-12 items-center">
        <img src={img('coran-pages.webp')} alt="Pages d'un Coran avec les règles de tajwid en couleurs" loading="lazy" width="1080" height="794" className="w-full rounded-[22px] lg:rounded-[28px]" />
        <div>
          <h2 className={title}>Le tajwid en couleurs</h2>
          <p className="mt-2 text-[17px] lg:text-[19px] font-semibold leading-relaxed text-txt-2 max-w-[46ch]">Dans nos Corans Tajwid de Dar Al Maarifa, chaque couleur montre une règle de lecture, expliquée en bas de la page. Le sens des mots difficiles est dans la marge.</p>
        </div>
      </section>}

      <section className="rounded-[22px] lg:rounded-[28px] bg-[#0D47A1] text-white p-5 lg:p-12 flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-12">
        <div className="flex-1">
          <h2 className="text-[25px] lg:text-[36px] font-black leading-[1.1]">Pour une mosquée, ou pour offrir</h2>
          <p className="mt-2 lg:mt-3 text-[17px] lg:text-[19px] font-semibold leading-snug text-[#DCE8FA] max-w-[46ch]">Vous en prenez plusieurs ? Dites-nous le modèle et combien il vous en faut, on vous fait un meilleur prix.</p>
        </div>
        <a href={buildWhatsAppLink('Bonjour, je voudrais plusieurs Corans.\nModèle : \nCombien : ')} {...out} className="press min-h-[56px] px-6 rounded-2xl bg-[#FFC107] text-[#14213D] text-[18px] font-black flex items-center justify-center gap-2.5"><MessageCircle size={22} strokeWidth={2.6} /> Demander le prix</a>
      </section>

      {shelf?.others.map(t => (
        <section key={t.id}>
          <h2 className={`${title} mb-4`}>{t.name}</h2>
          <ProductGrid products={sortForShop(t.products)} className={grid} />
        </section>
      ))}
    </div>
  );
}
