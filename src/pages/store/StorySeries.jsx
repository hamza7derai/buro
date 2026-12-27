import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, Headphones, X } from 'lucide-react';
import CachedImage from '../../components/CachedImage';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { bar, field, lineBtn, out, primary } from '../../components/store/ui';
import { useCart } from '../../context/CartContext';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import { useStories } from '../../hooks/useStories';
import { flat } from '../../lib/codes';
import { buildWhatsAppLink } from '../../lib/contact';
import { formatPrice, getPrice } from '../../lib/pricing';
import { ageText, inAge, langAge, packName, readSeries } from '../../lib/stories';

const h2 = 'text-[21px] lg:text-[26px] font-black leading-tight';
const short = n => formatPrice(n).replace(',00', '');
const FEW = 12;

function Series({ r, age, clearAge }) {
  const { s, titles, pack } = r;
  const toast = useToast();
  const { cartItems, addToCart, updateQuantity } = useCart();
  const [picked, setPicked] = useState(() => new Set());
  const [all, setAll] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(null);
  usePage('Histoires', { bar: true, tab: s.name });

  const words = flat(q).split(/\s+/).filter(Boolean);
  const right = titles.filter(t => (!age || inAge(t.ages, age)) && words.every(w => flat(`${t.n} ${t.title}`).includes(w)));
  const found = [...right.filter(t => !t.out), ...right.filter(t => t.out)]; // what can be bought first
  const list = all || words.length ? found : found.slice(0, FEW);
  const chosen = titles.filter(t => picked.has(t.p.id) && !t.out);
  const total = chosen.reduce((n, t) => n + getPrice(t.p).price, 0);
  const full = pack && pack.stock > 0 && total >= pack.price; // the pack costs less than what is ticked
  const toggle = id => setPicked(x => { const n = new Set(x); if (!n.delete(id)) n.add(id); return n; });

  // A title already in the cart is not added twice.
  function addTitles() {
    const fresh = chosen.filter(t => !cartItems.some(i => i.productId === t.p.id && !i.components));
    fresh.forEach(t => addToCart({ ...t.p, mainImage: t.p.mainImage || s.image }));
    toast(fresh.length ? `${fresh.length} livre${fresh.length > 1 ? 's' : ''} dans le panier` : 'Déjà dans le panier');
    setPicked(new Set());
  }
  function addPack() {
    const at = cartItems.findIndex(i => i.story && i.productId === s.id);
    if (at >= 0 && cartItems[at].qty >= pack.stock) { toast(pack.stock > 1 ? `Il reste ${pack.stock} packs` : 'Le pack est déjà dans le panier', 'info'); return; }
    if (at >= 0) updateQuantity(at, cartItems[at].qty + 1);
    else addToCart({ id: s.id, slug: '', name: packName(s), mainImage: s.image, totalStock: pack.stock, basePriceSell: pack.price }, null, 1, pack.price, pack.components, 0, { ratio: pack.price / pack.total, story: true });
    toast('Pack complet dans le panier');
    setPicked(new Set());
  }

  return (
    <>
      <div className="px-4 lg:px-0 pt-4 lg:pt-7 pb-6 flex flex-col gap-8 lg:gap-10 lg:max-w-[980px]">
        <section className="flex gap-4 lg:gap-9 items-start">
          {s.image && <CachedImage src={s.image} alt="" className="w-[132px] lg:w-[230px] shrink-0 rounded-xl shadow-md" />}
          <div className="flex-1 min-w-0 flex flex-col items-start gap-1.5">
            <h1 dir="auto" className="w-full text-[25px] lg:text-[42px] font-black leading-[1.2]">{s.name}</h1>
            <p className="text-[16px] lg:text-[18px] font-semibold text-txt-2">{langAge(s, r.ages)}</p>
            {s.publisher && <p className="text-[16px] lg:text-[18px] font-semibold text-txt-2"><bdi>{s.publisher}</bdi></p>}
            {s.audio && <span className="mt-1 h-9 px-3 rounded-[10px] bg-[#FFF1C2] text-[15px] font-extrabold flex items-center gap-1.5"><Headphones size={18} /> Avec audio</span>}
            <p className="mt-1.5 text-[27px] lg:text-[36px] font-black leading-tight">{r.varies && <small className="text-[16px] font-bold text-txt-2">Dès </small>}{short(r.price)} <small className="text-[16px] font-bold text-txt-2">le livre</small></p>
          </div>
        </section>
        {s.audio && <p className="-mt-3 text-[16px] font-bold leading-snug">Il y a un code sur la couverture : on le scanne avec un téléphone, et l'enfant écoute l'histoire en lisant.</p>}

        {pack && (
          <section className="rounded-[20px] bg-[#FFF1C2] p-4 lg:p-6 flex flex-col lg:flex-row lg:items-center gap-3.5">
            <div className="flex-1"><h2 className={h2}>Le pack complet</h2><p className="mt-1 text-[16px] font-bold">Les {pack.count} livres ensemble : <b className="text-[21px] font-black whitespace-nowrap">{short(pack.price)}</b>{pack.saved > 0 && <> au lieu de {short(pack.total)}</>}</p></div>
            {pack.stock > 0 ? <button onClick={addPack} className={primary}>Prendre les {pack.count} livres</button> : <a href={buildWhatsAppLink(`Bonjour, je voudrais le pack complet : ${s.name}`)} {...out} className={lineBtn}>Demander sur WhatsApp</a>}
          </section>
        )}

        {s.pages?.length > 0 && <section><h2 className={`${h2} mb-3`}>Dans le livre</h2><div className="flex gap-3 overflow-x-auto scrollbar-hide -mx-4 px-4 lg:mx-0 lg:px-0">{s.pages.map((src, i) => <button key={src} onClick={() => setPage(src)} aria-label={`Agrandir la page ${i + 1}`} className="press shrink-0 h-[200px] lg:h-[280px] rounded-2xl overflow-hidden border border-bord"><CachedImage src={src} alt="" className="h-full w-auto" /></button>)}</div></section>}

        <section>
          <h2 className={h2}>Choisissez les titres</h2>
          <div className="mb-3 flex flex-wrap items-center gap-x-3"><p className="text-[16px] font-semibold text-txt-2">{found.length} titre{found.length > 1 ? 's' : ''}{age ? ` pour ${age} ans` : ''}</p>{age && right.length < titles.length && <button onClick={clearAge} className="press min-h-11 text-[16px] font-extrabold text-blue underline">Voir tous les âges</button>}</div>
          {titles.length > FEW && <input type="search" dir="auto" value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher un titre" aria-label="Chercher un titre" className={`${field} mb-3`} />}
          <ul className="lg:grid lg:grid-cols-2 lg:gap-x-8">{list.map(t => {
            const on = picked.has(t.p.id) && !t.out;
            const { price, oldPrice } = getPrice(t.p);
            return (
              <li key={t.p.id} className="border-t border-bord"><label className={`relative min-h-[64px] px-2.5 py-3.5 flex items-start gap-3 rounded-xl ${t.out ? 'opacity-65' : 'cursor-pointer'} ${on ? 'bg-blue-light' : ''}`}>
                <input type="checkbox" checked={on} disabled={t.out} onChange={() => toggle(t.p.id)} className="peer sr-only" />
                <span aria-hidden="true" className={`w-[30px] h-[30px] shrink-0 rounded-[9px] border-2 grid place-items-center peer-focus-visible:ring-2 peer-focus-visible:ring-blue ${on ? 'bg-[#0D47A1] border-[#0D47A1] text-white' : 'border-[#9FB2CF] bg-white'}`}>{on && <Check size={20} strokeWidth={3.5} />}</span>
                {t.p.mainImage && <CachedImage src={t.p.mainImage} alt="" className="w-[52px] h-[70px] shrink-0 object-contain rounded-md" />}
                <span className="flex-1 min-w-0"><b className="block text-[18px] font-black leading-snug">{t.n > 0 && <span className="text-blue">{t.n} </span>}<bdi>{t.title}</bdi></b>{t.about && <span className="block text-[16px] font-semibold leading-snug text-txt-2"><bdi>{t.about}</bdi></span>}<span className={`block mt-0.5 text-[15px] font-extrabold ${t.out ? 'text-danger' : 'text-blue'}`}>{t.out ? 'Épuisé' : ageText(t.ages)}</span></span>
                {(r.varies || oldPrice > 0) && <b className="shrink-0 text-[17px] font-black">{short(price)}</b>}
              </label></li>
            );
          })}</ul>
          {!found.length && <p className="py-4 text-[17px] font-bold">Aucun titre trouvé.</p>}
          {found.length > list.length && <button onClick={() => setAll(true)} className={`${lineBtn} w-full mt-4`}>Voir les {found.length - list.length} autres</button>}
        </section>
        <Link to="/histoires" className={`${lineBtn} self-start max-lg:w-full`}>Les autres collections</Link>
      </div>

      {r.left > 0 ? <div className={`${bar} lg:!bottom-4 lg:max-w-[980px] lg:rounded-2xl lg:border lg:pb-3`}>
        {full && chosen.length < pack.count && <button onClick={addPack} className="press w-full min-h-11 mb-2 rounded-xl bg-[#FFF1C2] px-3 text-[15px] font-extrabold">Le pack des {pack.count} livres coûte {short(pack.price)}. Le prendre ?</button>}
        <div className="flex items-center gap-4"><p aria-live="polite" className="shrink-0"><span className="block text-[15px] font-bold leading-tight">{chosen.length} livre{chosen.length > 1 ? 's' : ''}</span><b className="block text-[22px] font-black leading-tight whitespace-nowrap">{short(total)}</b></p><button disabled={!chosen.length} onClick={full && chosen.length === pack.count ? addPack : addTitles} className={`${primary} flex-1`}>{full && chosen.length === pack.count ? `Prendre le pack, ${short(pack.price)}` : 'Ajouter au panier'}</button></div>
      </div> : <div className={bar}><a href={buildWhatsAppLink(`Bonjour, la collection « ${s.name} » est-elle disponible ?`)} {...out} className={primary}>Demander sur WhatsApp</a></div>}

      {page && <div role="dialog" aria-modal="true" aria-label="Page du livre" onClick={() => setPage(null)} className="fixed inset-0 z-[70] bg-[#14213D]/90 p-3 grid place-items-center"><button autoFocus onClick={() => setPage(null)} aria-label="Fermer" className="absolute top-3 right-3 w-12 h-12 rounded-full bg-white grid place-items-center"><X size={24} /></button><img src={page} alt="" className="max-w-full max-h-[88dvh] object-contain rounded-lg" /></div>}
    </>
  );
}

export default function StorySeries() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { list, loading } = useStories();
  const { products, loading: loadingProducts } = useProducts();
  const series = list.find(s => s.id === id && s.isVisible !== false);
  const r = useMemo(() => (series ? readSeries(series, products) : null), [series, products]);
  if (loading || loadingProducts) return <div className="px-4 lg:px-0 pt-5 flex flex-col gap-4"><Skeleton className="h-[190px] !rounded-[18px]" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>;
  if (!r?.titles.length) return <div className="px-4 py-16 flex flex-col items-center gap-5 text-center"><p className="text-[24px] font-black">Cette collection n'est plus là</p><Link to="/histoires" className={primary}>Voir les histoires</Link></div>;
  return <Series key={id} r={r} age={params.get('age') || ''} clearAge={() => setParams({}, { replace: true, preventScrollReset: true })} />;
}
