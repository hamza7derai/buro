import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { collection, doc } from 'firebase/firestore';
import { ArrowLeft, FileUp, Smartphone } from 'lucide-react';
import { db } from '../firebase';
import AddArticle from '../components/purchases/AddArticle';
import ArrivalRow, { COLS, money } from '../components/purchases/ArrivalRow';
import Num from '../components/purchases/Num';
import SupplierSheet from '../components/purchases/SupplierSheet';
import PickProduct from '../components/lists/PickProduct';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { useToast } from '../components/Toast';
import { useArrival, useArrivalActions, useArrivals } from '../hooks/useArrivals';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import { useBags } from '../hooks/useBags';
import { useProducts } from '../hooks/useProducts';
import { useCategories } from '../hooks/useCategories';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { useSuppliers } from '../hooks/useSuppliers';
import { bagCode, planBags, whatsappTo } from '../lib/bags';
import { flat } from '../lib/codes';
import { asNew, asPrepared, betterThan, cents, gotOf, isLinked, linkLine, makeLine, mixedColors, sellOf, totalsOf } from '../lib/purchases';
import { planChanges, pricePlan } from '../lib/productSmart';
import { currentSchoolYear } from '../lib/schoolLists';
import { readBonFile } from '../lib/readBon';
import Loading from '../components/Loading';

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const day = d => (d ? d.split('-').reverse().join('/') : '');
const s = n => (n > 1 ? 's' : '');
const topBtn = 'press h-12 px-4 rounded-xl bg-white/15 text-white text-[16px] font-extrabold flex items-center gap-2';
const HEAD = ['Code', 'Article', 'Quantité', 'Son prix', 'Remise', 'Achat', 'Total', 'Vous vendez'];

function TableHead({ back }) {
  return <div className={`hidden xl:grid ${COLS} gap-x-2 px-5 py-3 text-[15px] font-bold text-[#52617A]`}>{HEAD.map((h, i) => <span key={h} className={i > 1 ? 'text-right' : ''}>{back && i === 7 ? '' : h}</span>)}</div>;
}

// Bags that were waiting for what just came in.
function BagsToFill({ lines }) {
  const [season] = useState(currentSchoolYear);
  const { bags } = useBags(season);
  const { products, variantBarcodeIndex } = useProducts();
  const { confirmed } = useOrderNotifications();
  // A pack made by the shop: what came in are its articles.
  const ids = new Set(lines.flatMap(l => [l.productId, ...(products.find(p => p.id === l.productId)?.madeOf || []).flatMap(m => m.ids)]));
  const here = planBags(bags, products, confirmed, variantBarcodeIndex).needs.filter(n => n.product && ids.has(n.product.id) && n.have > 0);
  const numbers = [...new Map(here.flatMap(n => n.bags.filter(b => b.ok)).map(b => [b.id, b])).values()].filter(b => b.number);
  if (!numbers.length) return null;
  return (
    <section className="bg-white rounded-2xl p-5">
      <h2 className="text-[19px] font-black">{numbers.length} client{s(numbers.length)} attendai{numbers.length > 1 ? 'en' : ''}t ces articles</h2>
      <div className="flex flex-wrap gap-2 mt-3">{numbers.map(b => <Link key={b.id} to={b.online ? `/admin/commandes/${b.id}` : `/admin/preparations/${b.id}`} className="press min-w-[76px] h-12 px-3 rounded-xl bg-[#0D47A1] text-white grid place-items-center text-[19px] font-black tabular-nums">{bagCode(b.number)}</Link>)}</div>
    </section>
  );
}

// An arrival already in the stock: nothing to type any more.
function Finished({ arrival }) {
  const { products } = useProducts();
  const { suppliers } = useSuppliers();
  const { settle, cancel, setInvoice } = useArrivalActions();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoiceText] = useState(arrival.invoiceNumber || '');
  const back = arrival.kind === 'return';
  const cancelled = arrival.status === 'cancelled';
  const { missing } = totalsOf(arrival.lines, arrival.counts);
  const phone = suppliers.find(x => x.id === arrival.supplierId)?.phone;

  async function run(fn, done, ask) {
    if (busy || (ask && !window.confirm(ask))) return;
    setBusy(true);
    try { await fn(); toast(done); } catch (err) { console.error(err); toast(err.code === 'done' ? 'Déjà fait sur un autre appareil' : 'Pas enregistré. Vérifiez internet.', 'error'); }
    setBusy(false);
  }
  const claimText = `Bonjour, il manque dans votre bon ${arrival.number} du ${day(arrival.date)} :\n${missing.map(m => `- ${m.n} × ${m.line.name}`).join('\n')}\nLibrairie Younasser`;

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-4 md:px-8 pt-4 pb-5">
        <div className="flex items-center gap-1 -ml-2">
          <Link to="/admin/achats" aria-label="Retour aux achats" className="press w-11 h-11 grid place-items-center"><ArrowLeft size={24} /></Link>
          <h1 className="flex-1 min-w-0 text-[24px] font-black leading-tight"><bdi>{arrival.supplierName}</bdi></h1>
        </div>
        <div className="mt-1 text-[16px] font-bold text-[#DCE8FA]">{[back ? 'Retour' : 'Bon', arrival.number, `du ${day(arrival.date)}`].filter(Boolean).join(' ')}, {arrival.units} article{s(arrival.units)}</div>
        <div className="text-[40px] font-black tabular-nums leading-tight">{money(arrival.total)} DH</div>
        {cancelled && <div className="mt-2 inline-block bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-2 text-[16px] font-black">{arrival.oldBon ? 'Annulé' : 'Annulé, le stock a été remis comme avant'}</div>}
        {arrival.oldBon && !cancelled && <div className="mt-2 text-[16px] font-extrabold">Ancien bon : le stock n'a pas changé. <Link to="/admin/comptage" className="underline">Compter les articles</Link></div>}
      </header>
      <main className="px-3.5 md:px-8 py-4 flex flex-col gap-4">
        {arrival.claim === 'open' && !cancelled && (
          <section className="bg-[#FBE3E1] rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="text-[19px] font-black text-[#8C1D18]">À réclamer : {arrival.missingUnits} article{s(arrival.missingUnits)}, {money(arrival.missingAmount)} DH</h2>
            <ul className="text-[16px] font-extrabold">{missing.map(m => <li key={m.line.key}>{m.n} × <bdi>{m.line.name}</bdi></li>)}</ul>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => run(() => settle(arrival, 'received'), 'Ajouté au stock')} className="press min-h-12 px-5 rounded-xl bg-[#FFC107] text-[16px] font-black">Reçus maintenant</button>
              {phone && <a href={whatsappTo(phone, claimText)} target="_blank" rel="noreferrer" className="press min-h-12 px-5 rounded-xl bg-white text-[16px] font-extrabold flex items-center">Écrire sur WhatsApp</a>}
              <button disabled={busy} onClick={() => run(() => settle(arrival, 'dropped'), 'Réclamation fermée', 'Fermer cette réclamation ? Le stock ne change pas.')} className="press min-h-12 px-4 text-[16px] font-extrabold underline">Réglé autrement</button>
            </div>
          </section>
        )}
        {arrival.claim === 'received' && <p className="text-[16px] font-extrabold text-[#1B6B3A]">Les articles manquants sont arrivés après.</p>}
        {!back && !cancelled && !arrival.oldBon && <BagsToFill lines={arrival.lines} />}
        <section className="bg-white rounded-2xl overflow-hidden">
          <TableHead back={back} />
          {arrival.lines.map(l => <ArrivalRow key={l.key} line={l} product={products.find(p => p.id === l.productId)} count={arrival.counts?.[l.key]} sell={l.sell || 0} back={back} locked />)}
        </section>
        {!cancelled && (
          <section className="flex flex-wrap items-end gap-3">
            {!back && <form onSubmit={e => { e.preventDefault(); run(() => setInvoice(arrival.id, invoice.trim()), 'Facture notée'); }} className="flex items-end gap-2">
              <label className={labelCls}>N° de sa facture<input value={invoice} onChange={e => setInvoiceText(e.target.value)} placeholder="Quand elle arrive" autoComplete="off" className={fieldCls} /></label>
              {invoice.trim() !== (arrival.invoiceNumber || '') && <button className="press h-[52px] px-5 rounded-xl bg-[#FFC107] text-[16px] font-black">Noter</button>}
            </form>}
            <button disabled={busy} onClick={() => run(() => cancel(arrival), arrival.oldBon ? 'Annulé' : 'Annulé, stock remis', `Annuler ${back ? 'ce retour' : 'cet arrivage'} ? ${arrival.oldBon ? 'Les articles créés restent' : 'Le stock sera remis comme avant'}. Les prix ne changent pas.`)} className="press min-h-12 px-3 ml-auto text-[16px] font-extrabold text-[#B3261E] underline">Annuler {back ? 'ce retour' : 'cet arrivage'}</button>
          </section>
        )}
      </main>
    </div>
  );
}

function Draft({ id, saved, start }) {
  const { products, variantBarcodeIndex, costs, costsLoaded, getCost, findCode } = useProducts();
  const { suppliers } = useSuppliers();
  const { categories } = useCategories();
  const { arrivals } = useArrivals();
  const { orders } = usePurchaseOrders();
  const { saveDraft, deleteDraft, finish } = useArrivalActions();
  const navigate = useNavigate();
  const toast = useToast();
  const [head, setHead] = useState(() => (saved ? { kind: saved.kind, supplierId: saved.supplierId, supplierName: saved.supplierName, number: saved.number, date: saved.date, facture: saved.facture, paperTotal: saved.paperTotal, orderId: saved.orderId, oldBon: !!saved.oldBon }
    : { kind: start.kind || 'in', supplierId: start.supplierId || '', supplierName: '', number: '', date: today(), facture: false, paperTotal: null, orderId: start.orderId || null, oldBon: false }));
  const [lines, setLines] = useState(saved?.lines || []);
  const [sheet, setSheet] = useState(null); // 'finish' | 'supplier' | { pick: line } | { supplier: name }
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [toFocus, setToFocus] = useState(null);
  const exists = useRef(!!saved);
  const touched = useRef(false);
  const finished = useRef(false);
  const searchRef = useRef(null);
  const fileRef = useRef(null);

  const back = head.kind === 'return';
  const old = !back && !!head.oldBon;
  const supplier = suppliers.find(x => x.id === head.supplierId) || null;
  const counts = useMemo(() => (old ? {} : saved?.counts || {}), [saved, old]);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const colorsOf = useMemo(() => { const m = new Map(); variantBarcodeIndex.forEach(v => m.set(v.productId, [...(m.get(v.productId) || []), v])); return m; }, [variantBarcodeIndex]);

  const edit = data => { touched.current = true; setHead(h => ({ ...h, ...data })); };
  const change = useCallback(fn => { touched.current = true; setLines(fn); }, []);
  const setLine = useCallback((key, data) => change(list => list.map(l => (l.key === key ? { ...l, ...data } : l))), [change]);

  // An order received: its articles, less what came before.
  const order = head.orderId && orders.find(o => o.id === head.orderId);
  const filled = useRef(!!saved || !start.orderId);
  useEffect(() => {
    if (filled.current || !order || !products.length || !costsLoaded) return;
    filled.current = true;
    const sup = suppliers.find(x => x.id === order.supplierId) || null;
    edit({ supplierId: sup?.id || '' });
    setLines(order.items.map((i, orderIndex) => {
      const qty = Math.max(0, (i.quantityOrdered || 0) - (i.quantityReceived || 0));
      if (!qty) return null;
      const paper = { qty, orderIndex, name: i.name };
      const known = byId.get(i.productId);
      if (known) return makeLine({ product: known, paper, costs, supplier: sup });
      return { ...linkLine({ ...paper, code: i.barcode || '', ours: true }, { products, costs, supplier: sup, findCode }), orderIndex };
    }).filter(Boolean));
  }, [order, products, costsLoaded, suppliers]);

  // Saved by itself while typing.
  const data = useMemo(() => ({ ...head, number: head.number.trim(), supplierName: supplier?.name || head.supplierName || '', paperTotal: head.paperTotal || 0, lines }), [head, supplier, lines]);
  const save = useCallback(async () => {
    if (!touched.current || finished.current) return;
    touched.current = false;
    const isNew = !exists.current;
    exists.current = true;
    try { await saveDraft(id, data, isNew); } catch (err) { console.error(err); touched.current = true; if (isNew) exists.current = false; toast('Le brouillon ne s\'enregistre pas. Vérifiez internet.', 'error'); }
  }, [data, id]);
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; const t = setTimeout(save, 700); return () => clearTimeout(t); }, [save]);
  useEffect(() => () => { saveRef.current(); }, []);

  useEffect(() => {
    if (!toFocus) return;
    const row = document.querySelector(`[data-row="${toFocus.key}"]`);
    const field = row?.querySelector(toFocus.name ? '[data-step]' : '[data-step="qty"]');
    row?.scrollIntoView({ block: 'center' });
    field?.focus();
    setToFocus(null);
  }, [toFocus]);

  // Enter goes to the next field of the row, then back to the scan.
  const onKey = useCallback(e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const fields = [...e.currentTarget.querySelectorAll('[data-step]')];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) next.focus(); else searchRef.current?.focus();
  }, []);

  function add({ product, variant, code, qty }) {
    const there = lines.find(l => l.productId === product.id && (l.variantId || null) === (variant?.id || null));
    if (there) { toast('Déjà dans ce bon'); setToFocus({ key: there.key }); return; }
    const line = makeLine({ product, variant, paper: { code, qty }, costs, supplier });
    change(l => [...l, line]);
    setToFocus({ key: line.key });
  }
  const freshId = () => doc(collection(db, 'products')).id;
  function addNew(text) {
    if (back) { toast("Cet article n'est pas dans le magasin", 'error'); return; }
    const isCode = /^[\w./-]*\d[\w./-]*$/.test(text);
    const line = asNew(makeLine({ paper: isCode ? { code: text } : { name: text }, supplier }), products, freshId());
    change(l => [...l, line]);
    setToFocus({ key: line.key, name: isCode });
  }
  const remove = useCallback(key => change(l => l.filter(x => x.key !== key)), [change]);
  const pick = useCallback(line => setSheet({ pick: line }), []);
  const makeNew = useCallback(line => setLine(line.key, asNew(line, products, freshId())), [products, setLine]);
  function link(line, product) {
    setSheet(null);
    setLine(line.key, { productId: product.id, variantId: null, check: false, isNew: false });
  }

  function chooseSupplier(value) {
    if (value === '+') { setSheet({ supplier: '' }); return; }
    const next = suppliers.find(x => x.id === value) || null;
    edit({ supplierId: value });
    // The lines typed before get his codes and prices, if they have none.
    change(list => list.map(l => { if (l.listPrice > 0 || !l.productId || l.isNew) return l; const m = makeLine({ product: byId.get(l.productId), costs, supplier: next }); return { ...l, code: l.code || m.code, listPrice: m.listPrice, discount: m.discount }; }));
  }

  async function openFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (lines.length && !window.confirm('Remplacer les lignes déjà tapées par celles du fichier ?')) return;
    setBusy(true);
    try {
      const bon = await readBonFile(file);
      const sup = supplier || (bon.supplier && suppliers.find(x => flat(x.name).includes(flat(bon.supplier)) || flat(bon.supplier).includes(flat(x.name)))) || null;
      const read = bon.lines.map(l => asPrepared(linkLine(l, { products, costs, supplier: sup, findCode }), l, categories, products, freshId()));
      edit({ supplierId: sup?.id || '', number: bon.number || head.number, date: bon.date || head.date, paperTotal: bon.paperTotal || head.paperTotal, facture: bon.facture, oldBon: !!bon.oldBon && !head.orderId });
      setLines(read);
      const sum = totalsOf(read).total;
      setNote(`${read.length} lignes lues. ${bon.paperTotal && cents(sum - bon.paperTotal) === 0 ? 'Le total est le même que sur le bon.' : 'Vérifiez le total avec le papier.'}`);
      const noShelf = [...new Set(read.flatMap((l, i) => { const want = bon.lines[i].shelf || []; const has = [l.place?.categoryId, l.place?.subcategoryId, l.place?.typeId].filter(Boolean).length; return l.isNew && has < want.length ? [want[has]] : []; }))];
      if (noShelf.length) setNote(`Créez d'abord ${noShelf.map(n => `« ${n} »`).join(', ')} dans Catégories, puis ouvrez ce fichier de nouveau.`);
      if (!sup && bon.supplier) setSheet({ supplier: bon.supplier });
    } catch (err) {
      if (err.message !== 'scan') console.error(err);
      setNote(err.message === 'scan' ? "Ce PDF est une photo du papier, on ne peut pas le lire ici. Envoyez-le à Claude pour préparer le fichier, ou tapez les lignes." : "Ce fichier ne se lit pas. Tapez les lignes, ou envoyez-le à Claude pour préparer le fichier.");
    }
    setBusy(false);
  }

  const rows = lines.map(line => {
    const product = byId.get(line.productId);
    const colors = colorsOf.get(line.productId) || [];
    const mixed = !!product?.hasVariants && mixedColors(colors);
    return { line, product, colors, mixed, sell: mixed ? 0 : sellOf(line, product), sellBefore: product?.basePriceSell || 0, costBefore: product && !back ? getCost(product, line.variantId ? { id: line.variantId } : null) : 0 };
  });
  const named = rows.map(r => ({ ...r.line, name: r.product && !r.line.isNew && !r.line.check ? [r.product.name, r.colors.find(v => v.id === r.line.variantId)?.label].filter(Boolean).join(' ') : r.line.name.trim() }));
  const { total, units, missing, missingUnits, missingAmount } = totalsOf(named, counts);
  const gap = head.paperTotal > 0 ? cents(total - head.paperTotal) : null;
  const toLink = lines.filter(l => !isLinked(l)).length;
  const plans = [...new Map((back ? [] : rows).filter(r => r.product && !r.mixed && !r.line.check && r.sell > 0).map(r => [r.product.id, pricePlan(r.product, r.colors, () => r.sell)])).values()].filter(planChanges);
  const fresh = lines.filter(l => l.isNew);
  const unpriced = rows.filter(r => r.line.isNew && !(r.sell > 0)).length;
  const twin = head.number.trim() && arrivals.find(a => a.id !== id && a.status !== 'cancelled' && a.supplierId === head.supplierId && flat(a.number) === flat(head.number.trim()));
  const problem = !head.supplierId ? 'Choisissez le fournisseur' : !lines.length ? 'Ajoutez les articles' : toLink ? `${toLink} ligne${s(toLink)} à relier à un produit` : lines.some(l => !(l.qty > 0)) ? 'Une quantité manque' : fresh.some(l => !l.name.trim()) ? "Écrivez le nom du nouvel article" : back && lines.some(l => l.isNew) ? 'Retirez les nouveaux articles' : '';

  function ask() {
    if (problem) {
      toast(problem, 'error');
      const bad = lines.find(l => !isLinked(l) || !(l.qty > 0) || (l.isNew && !l.name.trim()));
      if (bad) document.querySelector(`[data-row="${bad.key}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSheet('finish');
  }

  async function confirm() {
    if (busy) return;
    if (!navigator.onLine) { toast('Il faut internet pour cela', 'error'); return; }
    setBusy(true);
    try {
      if (!exists.current || touched.current) await save();
      finished.current = true;
      await finish({ id, ...data, lines: rows.map((r, i) => ({ ...named[i], sell: r.mixed ? null : r.sell })) }, plans);
      toast(back ? 'Retiré du stock' : old ? 'Articles ajoutés, à compter' : 'Ajouté au stock');
      navigate(`/admin/achats/arrivage/${id}`, { replace: true, state: null });
    } catch (err) {
      finished.current = false;
      console.error(err);
      toast(err.code === 'done' ? 'Déjà ajouté sur un autre appareil' : "Rien n'a été enregistré. Vérifiez internet et réessayez.", 'error');
      setBusy(false);
    }
  }

  async function drop() {
    if (!window.confirm('Supprimer ce brouillon ?')) return;
    finished.current = true;
    try { if (exists.current) await deleteDraft(id); navigate('/admin/achats'); } catch (err) { finished.current = false; console.error(err); toast('Pas supprimé. Réessayez.', 'error'); }
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <header className="bg-[#0D47A1] text-white px-4 md:px-8 py-4 flex flex-wrap items-center gap-2">
          <Link to="/admin/achats" aria-label="Retour aux achats" className="press w-11 h-11 -ml-2 grid place-items-center"><ArrowLeft size={24} /></Link>
          <h1 className="flex-1 min-w-[200px] text-[24px] md:text-[28px] font-black leading-tight">{back ? 'Retour au fournisseur' : 'Nouvel arrivage'}{order && <span className="block text-[15px] font-bold text-[#DCE8FA]">Commande {order.orderNumber}</span>}</h1>
          {!back && !old && lines.length > 0 && <button onClick={async () => { await save(); navigate(`/admin/achats/arrivage/${id}/pointage`); }} className={topBtn}><Smartphone size={20} /> Pointer</button>}
          {!back && <button disabled={busy} onClick={() => fileRef.current.click()} className={topBtn}><FileUp size={20} /> Ouvrir un PDF</button>}
          <input ref={fileRef} type="file" accept=".pdf,.json,application/pdf,application/json" onChange={openFile} aria-label="Fichier du bon" className="hidden" />
        </header>
        <main className="px-3.5 md:px-8 py-5 flex flex-col gap-4">
          <section aria-label="Le bon" className="grid grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] gap-3">
            <label className={`${labelCls} col-span-2 lg:col-span-1`}>Fournisseur
              <select aria-label="Fournisseur" value={head.supplierId} onChange={e => chooseSupplier(e.target.value)} className={`${fieldCls} ${head.supplierId ? '' : '!border-[#A33B00]'}`}>
                <option value="">Choisir</option>
                {suppliers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                <option value="+">+ Nouveau fournisseur</option>
              </select>
            </label>
            <label className={labelCls}>{back ? 'N° du papier' : 'N° du bon'}<input value={head.number} onChange={e => edit({ number: e.target.value })} autoComplete="off" className={fieldCls} /></label>
            <label className={labelCls}>Date<input type="date" value={head.date} onChange={e => edit({ date: e.target.value })} className={`${fieldCls} !px-3`} /></label>
            {!back && <label className={`${labelCls} col-span-2 lg:col-span-1`}>Total écrit sur le bon<Num label="Total écrit sur le bon" value={head.paperTotal} onChange={paperTotal => edit({ paperTotal })} className="!h-[52px] !rounded-xl !px-4 !text-[18px] !text-left" /></label>}
          </section>
          {!back && !head.orderId && (
            <label className="press self-start min-h-12 flex items-center gap-3 text-[16px] font-extrabold cursor-pointer">
              <input type="checkbox" checked={old} onChange={e => edit({ oldBon: e.target.checked })} className="w-6 h-6 shrink-0 accent-[#0D47A1]" />
              <span>Ancien bon, ne pas toucher au stock<span className="block text-[15px] font-bold text-[#52617A]">Les articles et les prix sont ajoutés, vous comptez après</span></span>
            </label>
          )}
          {twin && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Ce numéro est déjà entré pour ce fournisseur, le {day(twin.date)}. <Link to={`/admin/achats/arrivage/${twin.id}`} className="underline">Le voir</Link></p>}
          {note && <p role="status" className="bg-[#E3EBF7] rounded-xl px-4 py-3 text-[16px] font-extrabold">{note}</p>}
          <div className="sticky top-2 z-20"><AddArticle supplierId={head.supplierId} onAdd={add} onNew={addNew} inputRef={searchRef} /></div>
          {lines.length > 0 && (
            <section className="bg-white rounded-2xl overflow-hidden">
              <TableHead back={back} />
              {rows.map((r, i) => <ArrivalRow key={r.line.key} line={r.line} name={named[i].name} product={r.product} count={counts[r.line.key]} sell={r.sell} sellBefore={r.sellBefore} mixed={r.mixed} costBefore={r.costBefore} back={back} usual={supplier?.discount ?? null}
                better={!back && supplier && r.product && !r.line.check ? betterThan(r.product, costs[r.product.id], suppliers, supplier.id, r.line.listPrice > 0 ? r.line.listPrice * (1 - (r.line.discount || 0) / 100) : 0) : null}
                onChange={setLine} onRemove={remove} onPick={pick} onNew={makeNew} onKey={onKey} />)}
            </section>
          )}
          <button onClick={drop} className="press self-start min-h-11 text-[16px] font-extrabold text-[#B3261E] underline">Supprimer ce brouillon</button>
        </main>
      </div>

      <footer className="shrink-0 bg-white border-t border-[#C9D5E8] px-4 md:px-8 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex-1 md:flex-none"><div className="text-[14px] font-bold text-[#52617A]">{lines.length} article{s(lines.length)}, {units} pièce{s(units)}</div><div className="text-[26px] md:text-[32px] leading-tight font-black tabular-nums whitespace-nowrap">{money(total)} DH</div></div>
        {gap !== null && <div aria-live="polite" className={`px-4 py-2.5 rounded-xl text-[16px] font-black ${gap === 0 ? 'bg-[#DDF1E4] text-[#145A32]' : 'bg-[#FBE3E1] text-[#8C1D18]'}`}>{gap === 0 ? 'Égal au bon' : `Écart de ${money(Math.abs(gap))} DH`}</div>}
        <div className="hidden lg:block text-[15px] font-extrabold">{[plans.length && `${plans.length} prix change${plans.length > 1 ? 'nt' : ''}`, fresh.length && `${fresh.length} nouve${fresh.length > 1 ? 'aux articles' : 'l article'}`, toLink && `${toLink} à relier`].filter(Boolean).join(', ')}</div>
        <button onClick={ask} className="press h-14 md:h-[60px] w-full md:w-auto md:ml-auto px-8 rounded-2xl bg-[#FFC107] text-[18px] font-black">{back ? 'Retirer du stock' : old ? 'Ajouter les articles' : 'Ajouter au stock'}</button>
      </footer>

      {sheet?.pick && <PickProduct line={{ listText: sheet.pick.name || sheet.pick.code }} products={products} onPick={p => link(sheet.pick, p)} onClose={() => setSheet(null)} />}
      {sheet && 'supplier' in Object(sheet) && <SupplierSheet start={sheet.supplier} onClose={() => setSheet(null)} onSaved={x => edit({ supplierId: x.id, supplierName: x.name })} />}
      {sheet === 'finish' && (
        <Sheet title={back ? 'Retirer du stock ?' : old ? 'Ajouter les articles ?' : 'Ajouter au stock ?'} onClose={() => setSheet(null)}>
          <div className="text-[18px] font-extrabold">{old ? `${lines.length} article${s(lines.length)}` : <>{units - missingUnits + lines.reduce((n, l) => n + Math.max(0, gotOf(l, counts) - l.qty), 0)} pièces</>}, <bdi>{supplier?.name}</bdi></div>
          {old && <p className="bg-[#E3EBF7] rounded-xl px-4 py-3 text-[16px] font-extrabold">Le stock ne change pas. Les nouveaux articles seront « à compter ».</p>}
          {gap !== null && gap !== 0 && <p className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Écart de {money(Math.abs(gap))} DH avec le papier</p>}
          {twin && <p className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Ce bon est déjà entré une fois</p>}
          {!back && missingUnits > 0 && <div className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-bold"><b className="font-black">Manquent, à réclamer : {money(missingAmount)} DH</b>{missing.map(m => <div key={m.line.key}>{m.n} × <bdi>{m.line.name}</bdi></div>)}</div>}
          {plans.length > 0 && (
            <div>
              <h3 className="text-[17px] font-black">Nouveaux prix de vente</h3>
              <ul className="max-h-[34vh] overflow-y-auto">{plans.map(p => <li key={p.product.id} className="py-2 border-t border-[#E4EAF4] first:border-0 flex items-center gap-3 text-[16px] font-bold"><bdi className="flex-1 min-w-0">{p.product.name}</bdi><span className="shrink-0 tabular-nums"><s className="text-[#52617A]">{p.before ? money(p.before) : 'sans prix'}</s> <b className="font-black">{money(p.after)}</b></span></li>)}</ul>
            </div>
          )}
          {fresh.length > 0 && <p className="text-[16px] font-bold">{fresh.length > 1 ? `${fresh.length} nouveaux articles seront créés, cachés` : 'Un nouvel article sera créé, caché'} sur le site en attendant la photo.{unpriced > 0 && ` ${unpriced} sans prix de vente.`}</p>}
          <button disabled={busy} onClick={confirm} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : 'Confirmer'}</button>
        </Sheet>
      )}
    </div>
  );
}

export default function Arrival() {
  const { id } = useParams();
  const { state } = useLocation();
  const { arrival, loading } = useArrival(id);
  const { loading: loadingProducts, costsLoaded } = useProducts();
  if (loading || loadingProducts || !costsLoaded) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[17px] font-bold text-[#52617A]"><Loading /></div>;
  if (!arrival && !state?.isNew) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-center text-[18px] font-extrabold"><div>Cet arrivage n'existe plus.<Link to="/admin/achats" className="mt-4 h-12 rounded-xl bg-[#FFC107] grid place-items-center">Retour aux achats</Link></div></div>;
  if (arrival && arrival.status !== 'draft') return <Finished key={id} arrival={arrival} />;
  return <Draft key={id} id={id} saved={arrival} start={state || {}} />;
}
