import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, PackagePlus, Plus, X } from 'lucide-react';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import CachedImage from '../components/CachedImage';
import Dot from '../components/Dot';
import Loading from '../components/Loading';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { useToast } from '../components/Toast';
import { useCategories } from '../hooks/useCategories';
import { useProducts } from '../hooks/useProducts';
import { deleteSeries, newSeriesId, saveSeries, useStories } from '../hooks/useStories';
import { flat } from '../lib/codes';
import { formatPrice } from '../lib/pricing';
import { digits, pricePlan, slugOf, toNumber } from '../lib/productSmart';
import { shrinkImage } from '../lib/shrinkImage';
import { isCounted } from '../lib/stock';
import { ageText, agesOf, findSeries, kidsShelf, LANGS, packOf, parseTitles, titleName, titleProduct, titlesOf } from '../lib/stories';
import { uploadProductImage } from '../lib/uploadImage';

const yellow = 'press min-h-14 px-5 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-60';
const line = 'press min-h-12 px-4 rounded-xl border-2 border-[#0D47A1] text-[#0D47A1] text-[16px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60';
const card = 'bg-white rounded-2xl p-4 md:p-6 flex flex-col gap-4';
const whole = v => v.replace(/\D/g, '').slice(0, 4);
const money = n => (n ? String(n).replace('.', ',') : '');

// "De 6 à 9 ans". The end can stay empty: "Dès 6 ans".
function Ages({ from, to, onChange, name = 'Âge' }) {
  const box = `${fieldCls} !w-[76px] text-center`;
  return (
    <div role="group" aria-label={name} className={labelCls}>{name}
      <div className="flex items-center gap-2 text-[16px] text-[#14213D]">De<input inputMode="numeric" value={from} onChange={e => onChange({ from: whole(e.target.value).slice(0, 2) })} aria-label={`${name}, de`} className={box} />à<input inputMode="numeric" value={to} onChange={e => onChange({ to: whole(e.target.value).slice(0, 2) })} aria-label={`${name}, à`} className={box} />ans</div>
    </div>
  );
}
const agesWrong = (from, to) => (Number(from) > 17 || Number(to) > 17 || (to && !(Number(to) >= Number(from))) ? "L'âge n'est pas bon" : '');

function Photo({ src, busy, onPick, onRemove, label, className = 'w-[92px] h-[120px]' }) {
  return (
    <span className="relative">
      <label className={`press relative ${className} shrink-0 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]`}>
        {src ? <CachedImage src={src} alt="" className="w-full h-full object-contain bg-white" /> : <span className="flex flex-col items-center gap-1 text-[14px] font-extrabold text-center px-1"><Camera size={26} />{label}</span>}
        {busy && <span className="absolute inset-0 bg-white/85 grid place-items-center text-[14px] font-extrabold">Envoi...</span>}
        <input type="file" accept="image/*" aria-label={label} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} className="sr-only" />
      </label>
      {src && onRemove && <button type="button" onClick={onRemove} aria-label={`Enlever : ${label}`} className="press absolute -top-2 -right-2 w-9 h-9 rounded-full bg-[#14213D] text-white grid place-items-center"><X size={18} /></button>}
    </span>
  );
}

function Details({ id, series, titles, list, onSaved }) {
  const { isAdmin } = useAuth();
  const { findCode, savePrices, updateMany } = useProducts();
  const toast = useToast();
  const [f, setF] = useState(() => ({
    name: series?.name || '', publisher: series?.publisher || '', language: series?.language || 'Arabe', price: money(series?.price), packPrice: money(series?.packPrice),
    from: series?.from ? String(series.from) : '', to: series?.to ? String(series.to) : '', codes: (series?.codes || []).join(', '), audio: !!series?.audio, visible: series?.isVisible !== false,
    image: series?.image || '', pages: series?.pages || [],
  }));
  const [busy, setBusy] = useState('');
  const set = d => setF(x => ({ ...x, ...d }));
  const sum = titles.length ? titles.reduce((s, t) => s + (t.p.basePriceSell || 0), 0) : 0;

  async function photo(key, file, done) {
    setBusy(key);
    try { done(await uploadProductImage(`histoires-${id}`, await shrinkImage(file, 1000))); } catch (err) { console.error(err); toast("La photo n'est pas partie. Réessayez.", 'error'); }
    setBusy('');
  }

  async function save(e) {
    e.preventDefault();
    const name = f.name.trim();
    const price = toNumber(f.price) || 0;
    const packPrice = toNumber(f.packPrice) || 0;
    const codes = [...new Set(f.codes.split(/[\s,;]+/).filter(Boolean))];
    const used = codes.map(c => [c, findCode(c)?.product.name || findSeries(list.filter(s => s.id !== id), c)?.name]).find(x => x[1]);
    const wrong = !name ? 'Écrivez le nom' : !(price > 0) ? "Écrivez le prix d'un livre" : agesWrong(f.from, f.to) || (used ? `Le code ${used[0]} est déjà à : ${used[1]}` : sum && packPrice > sum ? `Le pack est plus cher que les livres un par un (${formatPrice(sum)})` : '');
    if (wrong) { toast(wrong, 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy('save');
    try {
      const data = { name, publisher: f.publisher.trim(), language: f.language, price, packPrice, from: Number(f.from) || 0, to: Number(f.to) || 0, codes, audio: f.audio, isVisible: f.visible, image: f.image, pages: f.pages };
      await saveSeries(id, data, !series);
      if (series) {
        // The titles follow their collection, except those that had their own price.
        const next = titles.map(({ p, title }) => {
          const d = {};
          if (name !== series.name) { d.name = titleName(title, data); d.slug = slugOf(d.name); }
          if (data.publisher !== (p.bookInfo?.publisher || '') || data.language !== p.bookInfo?.language) d.bookInfo = { ...p.bookInfo, publisher: data.publisher, language: data.language };
          if (data.isVisible !== (series.isVisible !== false)) d.isVisible = data.isVisible;
          return { id: p.id, data: d };
        }).filter(x => Object.keys(x.data).length);
        if (next.length) await updateMany(next);
        const plans = titles.filter(t => price !== series.price && t.p.basePriceSell === series.price).map(t => pricePlan(t.p, [], () => price));
        if (plans.length) await savePrices(plans);
      }
      toast(series ? 'Collection enregistrée' : 'Ajoutez maintenant les titres');
      onSaved?.();
    } catch (err) { console.error(err); toast(err.code === 'permission-denied' ? 'Publiez les nouvelles règles, puis réessayez' : "Ce n'est pas enregistré. Réessayez.", 'error'); }
    setBusy('');
  }

  return (
    <form onSubmit={save} className={card}>
      <div className="flex gap-4">
        <Photo src={f.image} busy={busy === 'image'} label="Couverture" onPick={x => photo('image', x, image => set({ image }))} />
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <label className={labelCls}>Nom de la collection<input dir="auto" value={f.name} onChange={e => set({ name: e.target.value })} className={fieldCls} /></label>
          <label className={labelCls}>Éditeur<input dir="auto" value={f.publisher} onChange={e => set({ publisher: e.target.value })} className={fieldCls} /></label>
        </div>
      </div>
      <div role="group" aria-label="Langue" className="flex flex-wrap gap-2">{LANGS.map(l => <button key={l} type="button" aria-pressed={f.language === l} onClick={() => set({ language: l })} className={`press min-h-12 px-4 rounded-xl border-2 text-[16px] font-extrabold ${f.language === l ? 'bg-[#0D47A1] border-[#0D47A1] text-white' : 'border-[#C9D5E8]'}`}>{l}</button>)}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <label className={labelCls}>Prix d'un livre (DH)<input inputMode="decimal" value={f.price} onChange={e => set({ price: digits(e.target.value) })} className={fieldCls} /></label>
        <label className={labelCls}>Pack complet (DH)<input inputMode="decimal" value={f.packPrice} onChange={e => set({ packPrice: digits(e.target.value) })} placeholder="Pas de pack" className={fieldCls} /></label>
        <div className="col-span-2"><Ages from={f.from} to={f.to} onChange={set} /></div>
      </div>
      {sum > 0 && titles.length > 1 && <p className="-mt-1 text-[15px] font-bold text-[#52617A]">Les {titles.length} livres un par un : {formatPrice(sum)}</p>}
      <label className={labelCls}>Code de la collection ou du pack<input value={f.codes} onChange={e => set({ codes: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Code court, comme khadra, ou scan" autoComplete="off" className={fieldCls} /></label>
      <div className="flex flex-col gap-2"><span className="text-[15px] font-bold text-[#52617A]">Photos de l'intérieur, pour rassurer les parents</span><div className="flex flex-wrap gap-3">{f.pages.map((src, i) => <Photo key={src} src={src} label={`Page ${i + 1}`} onPick={x => photo('page', x, u => set({ pages: f.pages.map((y, n) => (n === i ? u : y)) }))} onRemove={() => set({ pages: f.pages.filter((_, n) => n !== i) })} />)}{f.pages.length < 4 && <Photo busy={busy === 'page'} label="Ajouter une page" onPick={x => photo('page', x, u => set({ pages: [...f.pages, u] }))} />}</div></div>
      <div className="flex flex-wrap gap-x-7">
        <label className="min-h-12 flex items-center gap-3 text-[17px] font-extrabold"><input type="checkbox" checked={f.audio} onChange={e => set({ audio: e.target.checked })} className="w-6 h-6 accent-[#0D47A1]" /> Avec audio (code à scanner)</label>
        <label className="min-h-12 flex items-center gap-3 text-[17px] font-extrabold"><input type="checkbox" checked={f.visible} onChange={e => set({ visible: e.target.checked })} className="w-6 h-6 accent-[#0D47A1]" /> Visible sur le site</label>
      </div>
      <button disabled={!!busy} className={yellow}>{busy === 'save' ? 'Un instant...' : series ? 'Enregistrer' : 'Continuer'}</button>
      {series && isAdmin && !titles.length && <button type="button" disabled={!!busy} onClick={async () => { if (window.confirm(`Supprimer « ${series.name} » ?`)) { try { await deleteSeries(id); onSaved?.(true); } catch (err) { console.error(err); toast("Ce n'est pas supprimé", 'error'); } } }} className="press min-h-11 text-[15px] font-extrabold text-[#B3261E]">Supprimer cette collection</button>}
    </form>
  );
}

// Many titles at once, from a pasted list.
function AddTitles({ series, titles, shelf, onClose }) {
  const { isAdmin } = useAuth();
  const { createProducts } = useProducts();
  const toast = useToast();
  const [text, setText] = useState('');
  const [rows, setRows] = useState(null);
  const [qty, setQty] = useState('1');
  const [cost, setCost] = useState('');
  const [busy, setBusy] = useState(false);
  const have = useMemo(() => new Set(titles.map(t => flat(t.title).trim())), [titles]);
  const set = (key, d) => setRows(l => l.map(r => (r.key === key ? { ...r, ...d } : r)));
  const chosen = rows?.filter(r => r.on) || [];

  function read() {
    const seen = new Set(have);
    const found = parseTitles(text).map(t => { const k = flat(t.title).trim(); const known = seen.has(k); seen.add(k); return { ...t, known, on: !known, qty: '' }; });
    if (!found.length) { toast('Collez ou écrivez les titres, un par ligne', 'error'); return; }
    const top = Math.max(0, ...titles.map(t => t.n));
    const typed = /^\s*[\d٠-٩]/.test(text);
    setRows(typed || !top ? found : found.map((r, i) => ({ ...r, n: top + i + 1 })));
  }

  async function save() {
    if (!chosen.length) { toast('Cochez au moins un titre', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy(true);
    try {
      const buy = isAdmin ? { basePriceCost: toNumber(cost) || 0, listPrice: 0, discount: 0 } : null;
      await createProducts(chosen.map(r => {
        const n = r.qty === '' ? qty : r.qty;
        return { id: doc(collection(db, 'products')).id, data: { ...titleProduct({ ...r, qty: Number(n) || 0 }, series, shelf), isVisible: series.isVisible !== false }, cost: buy, counted: n !== '' };
      }));
      toast(`${chosen.length} titre${chosen.length > 1 ? 's' : ''} ajouté${chosen.length > 1 ? 's' : ''}`);
      onClose();
    } catch (err) { console.error(err); toast(err.done ? `${err.done} titres ajoutés, puis coupé. Collez la liste encore, ceux-là seront reconnus.` : "Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(false); }
  }

  return (
    <Sheet wide title="Ajouter des titres" onClose={busy ? () => {} : onClose}>
      {!rows ? <>
        <p className="text-[16px] font-bold text-[#52617A] leading-snug">Un titre par ligne, avec son numéro si vous voulez. Après « | », une phrase sur l'histoire et son âge.</p>
        <textarea autoFocus dir="auto" value={text} onChange={e => setText(e.target.value)} aria-label="Liste des titres" placeholder={'1 سندريلا | Une jeune fille courageuse. | 6-9\n2 علاء الدين'} className="w-full min-h-[210px] rounded-xl border border-[#C9D5E8] p-4 text-[17px] font-bold leading-relaxed outline-none focus:border-[#0D47A1] placeholder:text-[#8393AC]" />
        <button onClick={read} className={yellow}>Continuer</button>
      </> : <>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Quantité de chaque<input inputMode="numeric" value={qty} onChange={e => setQty(whole(e.target.value))} placeholder="À compter" className={fieldCls} /></label>
          {isAdmin && <label className={labelCls}>Acheté, un livre (DH)<input inputMode="decimal" value={cost} onChange={e => setCost(digits(e.target.value))} className={fieldCls} /></label>}
        </div>
        <div className="flex items-center justify-between gap-3"><p className="text-[16px] font-bold text-[#52617A]">Décochez ceux que vous n'avez pas.</p><button onClick={() => setRows(l => l.map(r => ({ ...r, on: !chosen.length && !r.known })))} className="press min-h-11 shrink-0 text-[16px] font-extrabold text-[#0D47A1] underline">{chosen.length ? 'Tout décocher' : 'Tout cocher'}</button></div>
        <ul>{rows.map(r => (
          <li key={r.key} className="border-t border-[#E4EAF4] flex items-center gap-3 min-h-[60px] py-1.5">
            <label className="flex-1 min-w-0 min-h-11 flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={r.on} disabled={r.known} onChange={e => set(r.key, { on: e.target.checked })} className="w-6 h-6 shrink-0 accent-[#0D47A1]" /><b className="w-7 shrink-0 text-[16px] font-black text-[#0D47A1] tabular-nums">{r.n}</b><span className={`min-w-0 text-[17px] font-extrabold leading-tight ${r.on ? '' : 'text-[#52617A]'}`}><bdi>{r.title}</bdi><span className="block text-[14px] font-bold text-[#52617A]">{r.known ? 'Déjà ajouté' : [ageText(agesOf(r, series)), r.about].filter(Boolean).join(', ')}</span></span></label>
            {r.on && <input inputMode="numeric" value={r.qty} placeholder={qty || '?'} onChange={e => set(r.key, { qty: whole(e.target.value) })} aria-label={`Quantité de ${r.title}`} className={`${fieldCls} !w-[64px] !px-1 text-center shrink-0`} />}
          </li>
        ))}</ul>
        <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 pt-3 pb-5 bg-white border-t border-[#E4EAF4] flex gap-2.5"><button disabled={busy} onClick={() => setRows(null)} className={line}>Corriger</button><button disabled={busy} onClick={save} className={`${yellow} flex-1`}>{busy ? 'Un instant...' : `Ajouter ${chosen.length} titre${chosen.length > 1 ? 's' : ''}`}</button></div>
      </>}
    </Sheet>
  );
}

function EditTitle({ t, series, list, onClose }) {
  const { isAdmin } = useAuth();
  const { countProduct, deleteProduct, findCode, savePrices, updateMany } = useProducts();
  const toast = useToast();
  const p = t.p;
  const before = isCounted(p) ? String(p.totalStock ?? 0) : '';
  const [f, setF] = useState({ title: t.title, n: t.n ? String(t.n) : '', about: t.about, from: p.story.from ? String(p.story.from) : '', to: p.story.to ? String(p.story.to) : '', price: money(p.basePriceSell), code: p.barcode || p.codes?.[0] || '', qty: before, visible: p.isVisible !== false, image: p.mainImage || '' });
  const [busy, setBusy] = useState('');
  const set = d => setF(x => ({ ...x, ...d }));

  async function photo(file) {
    setBusy('image');
    try { set({ image: await uploadProductImage(p.id, await shrinkImage(file)) }); } catch (err) { console.error(err); toast("La photo n'est pas partie. Réessayez.", 'error'); }
    setBusy('');
  }
  async function save(e) {
    e.preventDefault();
    const title = f.title.trim();
    const price = toNumber(f.price) || 0;
    const code = f.code.trim();
    const owner = code && (findCode(code)?.product.id !== p.id ? findCode(code)?.product.name || findSeries(list, code)?.name : '');
    const wrong = !title ? 'Écrivez le titre' : !(price > 0) ? 'Écrivez le prix' : agesWrong(f.from, f.to) || (owner ? `Ce code est déjà à : ${owner}` : '');
    if (wrong) { toast(wrong, 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy('save');
    try {
      const long = /^\d{8,}$/.test(code);
      const was = p.barcode || p.codes?.[0] || '';
      const name = titleName(title, series);
      await updateMany([{ id: p.id, data: {
        ...(name !== p.name && { name, slug: slugOf(name) }), description: f.about.trim(), mainImage: f.image, isVisible: f.visible,
        ...(code !== was && { barcode: long ? code : '', codes: [...(!long && code ? [code] : []), ...(p.codes || []).filter(c => c !== was)] }),
        story: { series: series.id, n: Number(f.n) || 0, title, ...(f.from && { from: Number(f.from), to: Number(f.to) || 0 }) },
      } }]);
      if (price !== p.basePriceSell) await savePrices([pricePlan(p, [], () => price)]);
      if (f.qty !== '' && f.qty !== before) await countProduct(p, { total: Number(f.qty) });
      toast('Titre enregistré');
      onClose();
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(''); }
  }

  return (
    <Sheet title="Modifier le titre" onClose={busy ? () => {} : onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex gap-4"><Photo src={f.image} busy={busy === 'image'} label="Couverture" onPick={photo} onRemove={() => set({ image: '' })} />
          <div className="flex-1 min-w-0 flex flex-col gap-3"><label className={labelCls}>Titre<input dir="auto" value={f.title} onChange={e => set({ title: e.target.value })} className={fieldCls} /></label><label className={labelCls}>Numéro<input inputMode="numeric" value={f.n} onChange={e => set({ n: whole(e.target.value) })} className={fieldCls} /></label></div></div>
        <label className={labelCls}>Une phrase sur l'histoire<textarea dir="auto" value={f.about} onChange={e => set({ about: e.target.value })} className={`${fieldCls} !h-[88px] py-3 leading-snug`} /></label>
        <div className="grid grid-cols-2 gap-3"><label className={labelCls}>Prix (DH)<input inputMode="decimal" value={f.price} onChange={e => set({ price: digits(e.target.value) })} className={fieldCls} /></label><label className={labelCls}>Quantité{before === '' ? ', à compter' : ''}<input inputMode="numeric" value={f.qty} onChange={e => set({ qty: whole(e.target.value) })} className={fieldCls} /></label></div>
        <Ages from={f.from} to={f.to} onChange={set} name={`Son âge, si ce n'est pas ${ageText(agesOf(null, series)) || 'celui de la collection'}`} />
        <label className={labelCls}>Code-barres de ce livre<input value={f.code} onChange={e => set({ code: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Scanner, ou rien" autoComplete="off" className={fieldCls} /></label>
        <label className="min-h-12 flex items-center gap-3 text-[17px] font-extrabold"><input type="checkbox" checked={f.visible} onChange={e => set({ visible: e.target.checked })} className="w-6 h-6 accent-[#0D47A1]" /> Visible sur le site</label>
        <button disabled={!!busy} className={yellow}>{busy === 'save' ? 'Un instant...' : 'Enregistrer'}</button>
        {isAdmin && <button type="button" disabled={!!busy} onClick={async () => { if (!window.confirm(`Supprimer « ${t.title} » pour toujours ?`)) return; setBusy('save'); try { await deleteProduct(p.id); toast('Titre supprimé'); onClose(); } catch (err) { console.error(err); toast("Ce n'est pas supprimé", 'error'); setBusy(''); } }} className="press min-h-11 text-[15px] font-extrabold text-[#B3261E]">Supprimer ce titre</button>}
      </form>
    </Sheet>
  );
}

// Packs that just came: one more of each title.
function Receive({ series, titles, onClose }) {
  const { moveStock } = useProducts();
  const toast = useToast();
  const [n, setN] = useState('1');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    if (!(Number(n) > 0)) return;
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      moveStock(batch, titles.map(t => ({ productId: t.p.id, variantId: null, delta: Number(n) })), { type: 'receive', refId: series.id, ref: '', note: `${n} pack${n > 1 ? 's' : ''} de la collection` });
      await batch.commit();
      toast('Stock ajouté');
      onClose();
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(false); }
  }
  return (
    <Sheet title="Packs reçus" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-[17px] font-bold leading-snug">Chaque pack ajoute un livre à chacun des {titles.length} titres.</p>
        <label className={labelCls}>Nombre de packs<input autoFocus inputMode="numeric" value={n} onChange={e => setN(whole(e.target.value))} className={fieldCls} /></label>
        <button disabled={busy || !(Number(n) > 0)} className={yellow}>{busy ? 'Un instant...' : `Ajouter ${(Number(n) || 0) * titles.length} livres`}</button>
      </form>
    </Sheet>
  );
}

export default function StorySeries() {
  const { id: param } = useParams();
  const navigate = useNavigate();
  const { list, loading, failed } = useStories();
  const { products, loading: loadingProducts } = useProducts();
  const { categories } = useCategories();
  const [freshId] = useState(newSeriesId);
  const [sheet, setSheet] = useState(null); // 'add' | 'receive' | a title id
  const isNew = param === 'nouvelle';
  const id = isNew ? freshId : param;
  const series = list.find(s => s.id === id);
  const titles = useMemo(() => (series ? titlesOf(series, products) : []), [series, products]);
  const shelf = kidsShelf(categories);
  const pack = series && packOf(series, titles);
  const opened = titles.find(t => t.p.id === sheet);
  const close = () => setSheet(null);

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-3 py-4 md:px-8"><div className="max-w-[860px] mx-auto flex items-center gap-2"><Link to="/admin/histoires" aria-label="Retour" className="press w-11 h-11 shrink-0 grid place-items-center"><ArrowLeft size={26} /></Link><h1 className="flex-1 min-w-0 text-[24px] font-black leading-tight"><bdi>{series?.name || (isNew ? 'Nouvelle collection' : 'Collection')}</bdi><Dot /></h1></div></header>
      <main className="max-w-[860px] md:max-w-[924px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        {!isNew && (loading || loadingProducts) ? <Loading /> : !isNew && !series ? <p className="bg-white rounded-2xl px-5 py-7 text-[18px] font-extrabold">{failed ? 'Publiez les nouvelles règles, puis rechargez la page.' : "Cette collection n'existe plus."}</p> : <>
          <Details key={series ? 'edit' : 'new'} id={id} series={series} titles={titles} list={list} onSaved={gone => { if (gone === true) navigate('/admin/histoires', { replace: true }); else if (isNew) { navigate(`/admin/histoires/${id}`, { replace: true }); setSheet('add'); } }} />
          {series && <section className={card}>
            <div className="flex items-baseline justify-between gap-3"><h2 className="text-[22px] font-black">Les titres</h2>{titles.length > 0 && <span className="text-[16px] font-bold text-[#52617A]">{titles.length}{pack ? `, ${pack.stock} pack${pack.stock > 1 ? 's' : ''} complet${pack.stock > 1 ? 's' : ''}` : ''}</span>}</div>
            <div className="grid grid-cols-2 gap-2.5"><button disabled={!shelf} onClick={() => setSheet('add')} className={`${line} ${titles.length ? '' : 'col-span-2 !bg-[#FFC107] !border-[#FFC107] !text-[#14213D]'}`}><Plus size={20} /> Titres</button>{titles.length > 0 && <button onClick={() => setSheet('receive')} className={line}><PackagePlus size={20} /> Packs reçus</button>}</div>
            {titles.length > 0 && <ul>{titles.map(t => (
              <li key={t.p.id}><button onClick={() => setSheet(t.p.id)} className="press w-full min-h-[62px] py-2 border-t border-[#E4EAF4] flex items-center gap-3 text-left">
                <b className="w-7 shrink-0 text-[16px] font-black text-[#0D47A1] tabular-nums">{t.n || ''}</b>
                <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{t.title}</bdi></span><span className="block text-[14px] font-bold text-[#52617A]">{[ageText(t.ages), t.p.basePriceSell !== series.price && formatPrice(t.p.basePriceSell), t.p.isVisible === false && 'caché', !t.about && 'sans phrase'].filter(Boolean).join(', ')}</span></span>
                <b className={`shrink-0 min-w-11 h-9 px-2 rounded-lg grid place-items-center text-[17px] font-black tabular-nums ${!isCounted(t.p) ? 'bg-[#EAF0FA] text-[#52617A]' : t.out ? 'bg-[#FBE3E1] text-[#8C1D18]' : 'bg-[#E3F1E7] text-[#1B6B3A]'}`} aria-label="En stock">{isCounted(t.p) ? t.p.totalStock ?? 0 : '?'}</b>
              </button></li>
            ))}</ul>}
          </section>}
        </>}
      </main>
      {sheet === 'add' && series && <AddTitles series={series} titles={titles} shelf={shelf} onClose={close} />}
      {sheet === 'receive' && <Receive series={series} titles={titles} onClose={close} />}
      {opened && <EditTitle key={opened.p.id} t={opened} series={series} list={list} onClose={close} />}
    </div>
  );
}
