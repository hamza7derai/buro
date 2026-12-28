import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Dot from '../components/Dot';
import Loading from '../components/Loading';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import ProductSheet from '../components/products/ProductSheet';
import SeriesSheet from '../components/products/SeriesSheet';
import SupplierSheet from '../components/purchases/SupplierSheet';
import { useToast } from '../components/Toast';
import { useProducts } from '../hooks/useProducts';
import { useSuppliers } from '../hooks/useSuppliers';
import { flat, searchProducts } from '../lib/codes';
import { MANUEL_MATIERES } from '../lib/manuelLevels';
import { subjectIn } from '../lib/productSmart';
import { formatPrice } from '../lib/pricing';
import { sellerOf } from '../lib/purchases';
import { shortGrade } from '../lib/schoolLists';
import { allPublishers, allSeries, keyOf, knownPublisher, leaveSeries, publisherOf, twinHouses } from '../lib/series';
import { isCounted } from '../lib/stock';

const yellow = 'press min-h-14 px-5 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-60';
const stockOf = books => books.reduce((n, b) => n + Math.max(0, b.p.totalStock ?? 0), 0);

// Where it is bought. "Il vend lui-même" makes the publisher a supplier in one tap.
function Seller({ name, value, none, onChange, onNew }) {
  const { suppliers } = useSuppliers();
  return (
    <select aria-label={`Fournisseur de ${name}`} value={value?.id || ''} onChange={e => (e.target.value === '+' ? onNew() : onChange(e.target.value))} className={`h-12 w-full min-w-0 rounded-xl border px-3 text-[16px] font-extrabold outline-none focus:border-[#0D47A1] ${value || !/^Choisir/.test(none) ? 'border-[#C9D5E8] bg-white' : 'border-[#FFC107] bg-[#FFF1C2]'}`}>
      <option value="">{none}</option>
      {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      <option value="+">+ Nouveau fournisseur</option>
    </select>
  );
}

function Detail({ series, publishers, onClose, onOpen, onAdd, onNewSupplier }) {
  const { isAdmin } = useAuth();
  const { products, updateMany } = useProducts();
  const { suppliers, setSeller } = useSuppliers();
  const toast = useToast();
  const [name, setName] = useState(series.name);
  const [publisher, setPublisher] = useState(series.publisher);
  const [subject, setSubject] = useState(series.subject || subjectIn(series.name));
  const [q, setQ] = useState(null);
  const [busy, setBusy] = useState(false);
  const own = sellerOf(series.name, suppliers);
  const house = sellerOf(series.publisher, suppliers);
  const found = q?.trim() ? searchProducts(q, products.filter(p => p.isManuel && !series.books.some(b => b.p.id === p.id))).slice(0, 8) : [];
  const changed = name.trim() !== series.name || publisher.trim() !== series.publisher || subject !== series.subject;

  async function run(fn, said) {
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return false; }
    setBusy(true);
    try { await fn(); if (said) toast(said); return true; } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); return false; } finally { setBusy(false); }
  }
  async function takeOut(p) {
    const to = leaveSeries(p, series, products);
    const put = value => updateMany([{ id: p.id, data: { series: value } }]);
    if (!await run(() => put(to.value), '')) return;
    toast(to.name ? <>Rangé dans « <bdi>{to.name}</bdi> »</> : 'Sorti de la série', 'success', { label: 'Annuler', run: () => put(p.series || '').then(() => toast('Remis dans la série'), () => toast("Ce n'est pas enregistré. Réessayez.", 'error')) });
  }
  async function save(e) {
    e.preventDefault();
    const title = name.trim();
    if (!title) { toast('Écrivez le nom', 'error'); return; }
    const maker = knownPublisher(publisher.trim(), publishers);
    const list = series.books.map(({ p }) => ({ id: p.id, data: {
      ...(title !== series.name && { series: title }),
      ...(maker !== publisherOf(p) && { 'manuelInfo.edition': maker }),
      ...(subject !== (p.manuelInfo?.subject || '') && (subject !== series.subject) && { 'manuelInfo.subject': subject }),
    } })).filter(x => Object.keys(x.data).length);
    if (await run(async () => { await updateMany(list); if (isAdmin && own && title !== series.name) await setSeller(title, own.id, series.name); }, 'Série enregistrée')) onClose();
  }

  return (
    <Sheet title={series.name} onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={save} className="flex flex-col gap-3.5">
        <label className={labelCls}>Nom de la série<input dir="auto" value={name} onChange={e => setName(e.target.value)} className={fieldCls} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Éditeur<input dir="auto" list="maisons" value={publisher} onChange={e => setPublisher(e.target.value)} onBlur={() => setPublisher(v => knownPublisher(v, publishers))} className={fieldCls} /></label>
          <datalist id="maisons">{publishers.filter(x => x.key).map(x => <option key={x.key} value={x.name} />)}</datalist>
          <label className={labelCls}>Matière<select value={subject} onChange={e => setSubject(e.target.value)} className={fieldCls}><option value="">—</option>{[...new Set([...MANUEL_MATIERES, subject].filter(Boolean))].map(m => <option key={m}>{m}</option>)}</select></label>
        </div>
        {changed && <button disabled={busy} className={yellow}>{busy ? 'Un instant...' : `Enregistrer pour ${series.books.length > 1 ? `les ${series.books.length} livres` : 'ce livre'}`}</button>}
      </form>
      {isAdmin && <label className={labelCls}>Vous la prenez chez<Seller name={series.name} value={own} none={house ? `${house.name}, comme l'éditeur` : 'Choisir le fournisseur'} onChange={id => run(() => setSeller(series.name, id), 'Fournisseur enregistré')} onNew={() => onNewSupplier(series.name)} /></label>}
      <section>
        <h3 className="text-[18px] font-black mb-1">{series.books.length} livre{series.books.length > 1 ? 's' : ''}</h3>
        <ul>{series.books.map(({ p, grade }) => (
          <li key={p.id} className="border-t border-[#E4EAF4] flex items-center gap-2">
            <button onClick={() => onOpen(p)} className="press flex-1 min-w-0 min-h-[60px] py-2 flex items-center gap-3 text-left"><b className="w-14 shrink-0 text-[16px] font-black text-[#0D47A1]">{shortGrade(grade) || '?'}</b><span className="flex-1 min-w-0"><span className="block text-[16px] font-extrabold leading-tight"><bdi>{p.name}</bdi></span><span className="block text-[14px] font-bold text-[#52617A]">{p.basePriceSell > 0 ? formatPrice(p.basePriceSell) : 'Sans prix'}, {isCounted(p) ? `${p.totalStock ?? 0} en stock` : 'à compter'}</span></span></button>
            <button disabled={busy} onClick={() => takeOut(p)} aria-label={`Sortir ${p.name} de la série`} className="press w-11 h-11 shrink-0 grid place-items-center text-[#52617A]"><X size={20} /></button>
          </li>
        ))}</ul>
        {series.missing.length > 0 && <div className="mt-3 rounded-2xl bg-[#FFF1C2] p-3.5"><p className="text-[16px] font-extrabold">Il manque {series.missing.map(shortGrade).join(', ')}</p><div className="mt-2 flex flex-col gap-2">{series.missing.map(g => <div key={g} className="flex gap-2"><button onClick={() => onAdd(g)} className="press flex-1 min-h-11 px-4 rounded-xl bg-white text-[16px] font-extrabold flex items-center justify-center gap-1"><Plus size={18} /> {shortGrade(g)}</button><button disabled={busy} onClick={() => run(() => updateMany(series.books.map(({ p }) => ({ id: p.id, data: { noClass: [...new Set([...(p.noClass || []), g])] } }))), `${shortGrade(g)} n'est plus demandé`)} aria-label={`${shortGrade(g)} n'existe pas`} className="press flex-1 min-h-11 px-3 rounded-xl border-2 border-[#D49A00] text-[16px] font-extrabold">N'existe pas</button></div>)}</div></div>}
        <div className="mt-3 flex flex-wrap gap-x-5"><button onClick={() => onAdd('')} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1] underline">Ajouter une classe</button>{q === null && <button onClick={() => setQ('')} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1] underline">Un livre qui existe déjà</button>}</div>
        {q !== null && <div className="mt-2"><input autoFocus dir="auto" value={q} onChange={e => setQ(e.target.value)} placeholder="Nom ou code du livre" aria-label="Livre à ajouter à la série" className={fieldCls} />{found.map(p => <button key={p.id} disabled={busy} onClick={async () => { if (await run(() => updateMany([p, ...series.books.filter(b => keyOf(b.p.series || '') !== keyOf(series.name)).map(b => b.p)].map(x => ({ id: x.id, data: { series: series.name } }))), 'Ajouté à la série')) setQ(null); }} className="press w-full min-h-12 py-2 border-b border-[#E4EAF4] text-left text-[16px] font-extrabold"><bdi>{p.name}</bdi></button>)}</div>}
      </section>
    </Sheet>
  );
}

const APART = 'younasser_editeurs_differents';
const VIEWS = [['all', 'Toutes'], ['missing', 'Classe manquante'], ['seller', 'Sans fournisseur'], ['house', 'Sans éditeur']];

export default function Series() {
  const { isAdmin } = useAuth();
  const { products, loading, updateMany } = useProducts();
  const { suppliers, setSeller } = useSuppliers();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [view, setView] = useState('all');
  const [sheet, setSheet] = useState(null); // { add } | { product } | { supplier: name }
  const [busy, setBusy] = useState(false);

  const series = useMemo(() => allSeries(products), [products]);
  const publishers = useMemo(() => allPublishers(products, series), [products, series]);
  const opened = series.find(s => s.key === params.get('serie'));
  const open = key => setParams(key ? { serie: key } : {}, { replace: true });
  const sellerFor = s => sellerOf(s.name, suppliers) || sellerOf(s.publisher, suppliers);
  const test = { all: () => true, missing: s => s.missing.length > 0, seller: s => !sellerFor(s), house: s => !s.publisher };
  const words = flat(q).split(/\s+/).filter(Boolean);
  const hit = (s, x) => test[view](s) && words.every(w => flat(`${s.name} ${x.names.join(' ')} ${s.subject} ${sellerFor(s)?.name || ''}`).includes(w));
  const shown = publishers.map(x => ({ ...x, series: x.series.filter(s => hit(s, x)) })).filter(x => x.series.length);
  const [apart, setApart] = useState(() => { try { return JSON.parse(localStorage.getItem(APART)) || []; } catch { return []; } });
  const twice = [...publishers.filter(x => x.names.length > 1), ...twinHouses(publishers)].filter(x => !apart.includes(x.key));
  const different = key => { const next = [...apart, key]; setApart(next); try { localStorage.setItem(APART, JSON.stringify(next)); } catch { /* asked again next time */ } };

  async function run(fn, said) {
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy(true);
    try { await fn(); toast(said); } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); }
    setBusy(false);
  }
  const keep = (x, name) => run(() => updateMany(x.books.filter(p => publisherOf(p) !== name).map(p => ({ id: p.id, data: { 'manuelInfo.edition': name } }))), `${name} partout`);

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-3 py-4 md:px-8"><div className="max-w-[860px] mx-auto flex items-center gap-2"><Link to="/admin/produits" aria-label="Retour aux produits" className="press w-11 h-11 shrink-0 grid place-items-center"><ArrowLeft size={26} /></Link><h1 className="flex-1 text-[26px] font-black leading-none">Séries<Dot /></h1><button onClick={() => setSheet({ add: {} })} className="press h-12 px-4 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black flex items-center gap-2"><Plus size={21} /> Série</button></div></header>
      <main className="max-w-[860px] md:max-w-[924px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        <input type="search" dir="auto" value={q} onChange={e => setQ(e.target.value)} placeholder="Série, éditeur ou fournisseur" aria-label="Chercher une série" className={`${fieldCls} !bg-white`} />
        <div role="group" aria-label="Montrer" className="flex gap-2 overflow-x-auto scrollbar-hide -mx-3.5 px-3.5 md:mx-0 md:px-0">{VIEWS.filter(([k]) => k !== 'seller' || isAdmin).map(([k, l]) => { const n = series.filter(test[k]).length; return (k === 'all' || k === view || n > 0) && <button key={k} aria-pressed={view === k} onClick={() => setView(k)} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold whitespace-nowrap ${view === k ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l} {n}</button>; })}</div>
        {loading && <Loading />}
        {twice.map(x => (
          <section key={x.key} className="bg-[#FFF1C2] rounded-2xl p-4"><h2 className="text-[17px] font-black">Le même éditeur, écrit de {x.names.length} façons</h2><p className="mt-0.5 text-[16px] font-bold">Quel nom garder ?</p><div className="mt-2.5 flex flex-wrap gap-2">{x.names.map(n => <button key={n} disabled={busy} onClick={() => keep(x, n)} className="press min-h-12 px-4 rounded-xl bg-white text-[16px] font-extrabold disabled:opacity-60"><bdi>{n}</bdi> <span className="text-[#52617A]">{x.books.filter(p => publisherOf(p).trim() === n).length}</span></button>)}{x.key.includes('+') && <button onClick={() => different(x.key)} className="press min-h-12 px-2 text-[16px] font-extrabold text-[#0D47A1] underline">Ce sont deux éditeurs</button>}</div></section>
        ))}
        {shown.map(x => {
          const seller = sellerOf(x.name, suppliers);
          return (
            <section key={x.key} className="bg-white rounded-2xl overflow-hidden">
              <div className="p-4 pb-3 flex flex-col sm:flex-row sm:items-center gap-2.5 border-b-[3px] border-[#0D47A1]">
                <div className="flex-1 min-w-0"><h2 className="text-[20px] font-black leading-tight"><bdi>{x.name || 'Sans éditeur'}</bdi></h2><p className="text-[15px] font-bold text-[#52617A]">{x.series.length} série{x.series.length > 1 ? 's' : ''}, {x.series.reduce((n, s) => n + s.books.length, 0)} livre{x.series.reduce((n, s) => n + s.books.length, 0) > 1 ? 's' : ''}</p></div>
                {isAdmin && x.key && <div className="sm:w-[270px] shrink-0"><Seller name={x.name} value={seller} none="Choisir le fournisseur" onChange={id => run(() => setSeller(x.name, id), 'Fournisseur enregistré')} onNew={() => setSheet({ supplier: x.name })} /></div>}
              </div>
              <ul>{x.series.map(s => {
                const other = isAdmin && sellerOf(s.name, suppliers);
                return (
                  <li key={s.key} className="border-t first:border-0 border-[#E4EAF4]"><button onClick={() => open(s.key)} className="press w-full min-h-[68px] px-4 py-3 flex items-center gap-3 text-left">
                    <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{s.name}</bdi></span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">{s.grades.map(g => <span key={g} className="h-7 px-2 rounded-lg bg-[#DCE8FA] text-[#0D47A1] text-[14px] font-black grid place-items-center">{shortGrade(g)}</span>)}{s.missing.map(g => <span key={g} className="h-7 px-2 rounded-lg border-2 border-dashed border-[#D49A00] text-[#7A5000] text-[14px] font-black grid place-items-center" aria-label={`${shortGrade(g)} manque`}>{shortGrade(g)} ?</span>)}<span className="text-[14px] font-bold text-[#52617A]">{!s.grades.length && `${s.books.length} livre${s.books.length > 1 ? 's' : ''}, `}{stockOf(s.books)} en stock{other ? <>, chez <bdi>{other.name}</bdi></> : ''}</span></span></span>
                    <ChevronRight size={20} className="shrink-0 text-[#52617A]" />
                  </button></li>
                );
              })}</ul>
            </section>
          );
        })}
        {!loading && !shown.length && <p className="bg-white rounded-2xl px-5 py-7 text-[18px] font-extrabold">{series.length ? 'Aucune série trouvée.' : 'Pas encore de manuel.'}</p>}
      </main>
      {opened && !sheet && <Detail key={opened.key} series={opened} publishers={publishers} onClose={() => open('')} onOpen={p => setSheet({ product: p.id })} onAdd={only => setSheet({ add: { ...opened, only } })} onNewSupplier={name => setSheet({ supplier: name })} />}
      {sheet?.add && <SeriesSheet start={sheet.add} onClose={() => setSheet(null)} onDone={() => setSheet(null)} />}
      {sheet?.supplier && <SupplierSheet start={sheet.supplier} owns={[sheet.supplier]} onClose={() => setSheet(null)} />}
      {sheet?.product && products.some(p => p.id === sheet.product) && <ProductSheet key={sheet.product} product={products.find(p => p.id === sheet.product)} onClose={() => setSheet(null)} onOpen={p => setSheet({ product: p.id })} />}
    </div>
  );
}
