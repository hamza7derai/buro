import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, User, Pencil, Trash2, Printer, Pause, FileText, Backpack } from 'lucide-react';
import { collection, deleteDoc, doc, increment, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { usePOSCart, lineKey, signOf } from '../context/POSCartContext';
import { useProducts } from '../hooks/useProducts';
import { useServices } from '../hooks/useServices';
import { useSaleEdit } from '../hooks/useSaleEdit';
import { useStories } from '../hooks/useStories';
import { useToast } from '../components/Toast';
import BarcodeIcon from '../components/BarcodeIcon';
import { BooksDrawing } from '../components/Drawings';
import FindProduct, { Price } from '../components/caisse/FindProduct';
import ClientPicker from '../components/caisse/ClientPicker';
import PriceSheet from '../components/caisse/PriceSheet';
import StoryPicker from '../components/caisse/StoryPicker';
import Sheet from '../components/caisse/Sheet';
import PromoTag from '../components/PromoTag';
import InvoiceSheet from '../components/invoices/InvoiceSheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { numberKey } from '../lib/bags';
import { moneyOf, onAccount as isAccount, paidLater } from '../lib/editSale';
import { beep } from '../lib/beep';
import { allByCode, allByEnd, searchProducts } from '../lib/codes';
import { DESKS, commitSale, getDesk, nextTicketNumber, saveDesk } from '../lib/desk';
import { printBon } from '../components/invoices/printInvoice';
import { printTickets, saleCopies } from '../lib/printTickets';
import { formatPrice, getPrice } from '../lib/pricing';
import { insideOf, isMade, packInCart, pickInside, piecesLeft, scanPiece } from '../lib/compose';
import { currentSchoolYear } from '../lib/schoolLists';
import { findService, tierPrice } from '../lib/services';
import { findSeries, packName, packOf, titlesOf } from '../lib/stories';
import { isCounted, variantStock } from '../lib/stock';
import { KIND_LABELS, toStockLines } from '../lib/stockMoves';
import Loading from '../components/Loading';

const REFUSED_KEY = 'younasser_refused_sales';
const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const cents = n => Math.round(n * 100) / 100;
const lineTotal = i => cents(signOf(i) * i.priceSell * i.qty * (1 - (i.remise || 0) / 100));
const plain = n => formatPrice(n).replace(' DH', '');

function DeskChoice({ onPick }) {
  return (
    <div className="h-full bg-[#F3F6FB] text-[#14213D] grid place-items-center p-6">
      <div className="text-center flex flex-col items-center gap-5">
        <h1 className="text-[28px] font-black leading-tight">Quel est le numéro de cet ordinateur ?</h1>
        <p className="text-[17px] font-semibold text-[#52617A] max-w-[420px]">Le numéro de ses tickets commence par lui. Chaque ordinateur doit avoir un numéro différent.</p>
        <div className="flex gap-3">
          {DESKS.map(n => <button key={n} onClick={() => onPick(n)} className="press w-24 h-24 rounded-2xl bg-[#0D47A1] text-white text-[44px] font-black">{n}</button>)}
        </div>
      </div>
    </div>
  );
}

function ChooseVariant({ product, variants, onPick, onClose }) {
  return (
    <Sheet title={product.name} onClose={onClose}>
      <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
        {!variants && <p className="text-[16px] font-bold text-[#52617A]"><Loading /></p>}
        {variants?.map(v => (
          <button key={v.id} onClick={() => onPick(v)} className="press shrink-0 min-h-[56px] rounded-xl bg-[#F3F6FB] px-4 py-2 flex items-center gap-4 text-left">
            <span className="flex-1 text-[17px] font-extrabold">{v.label}{product.stockByVariant !== false && isCounted(product) && <span className="block text-[14px] font-bold text-[#52617A]">{variantStock(product, v)} en stock</span>}</span>
            <Price {...getPrice(product, v)} />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

// What a changed sale means for the client, now.
function EditMoney({ money, account }) {
  const due = money.fields.dueAmount;
  const [text, value, bg] = account ? [due < 0 ? 'Avoir du client' : 'Reste à payer', Math.abs(due), 'bg-[#FFF6DA]']
    : money.cash > 0 ? ['À demander au client', money.cash, 'bg-[#DCF3E3]'] : money.cash < 0 ? ['À rendre au client', -money.cash, 'bg-[#FFF6DA]'] : ['Rien à payer ni à rendre', null, 'bg-[#F3F6FB]'];
  return <div className={`rounded-xl px-4 py-3.5 flex flex-wrap justify-between items-baseline gap-x-3 font-extrabold ${bg}`}><span className="text-[16px]">{text}</span>{value !== null && <span className="text-[24px] tabular-nums whitespace-nowrap">{plain(value)} DH</span>}</div>;
}

export default function POS() {
  const { products, fetchVariants, variantBarcodeIndex, moveStock, findCode } = useProducts();
  const { user, userData, isManager } = useAuth();
  const saveEdit = useSaleEdit();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    cart, selectedClient, remiseGlobalDH, montantRecu, editing, setSelectedClient, setRemiseGlobalDH, setMontantRecu,
    addToCart, removeItem, changeQty, setQty, setKind, setInside, makePack, editLine, clearCart, loadDraft,
  } = usePOSCart();

  const { services: allServices } = useServices();
  const { list: series } = useStories();
  const services = useMemo(() => allServices.filter(s => s.active !== false), [allServices]);

  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);

  const [desk, setDesk] = useState(getDesk);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState(null); // { text, error }
  const [flash, setFlash] = useState(null);
  const [sheet, setSheet] = useState(null); // 'find' | 'client' | 'pay' | 'account' | 'holds' | { variant }
  const [findText, setFindText] = useState('');
  const [missing, setMissing] = useState('');
  const [saving, setSaving] = useState(false);
  const [paidNow, setPaidNow] = useState('');
  const [holds, setHolds] = useState([]);
  const [waiting, setWaiting] = useState(0); // sales kept here until the internet is back
  const [refused, setRefused] = useState(() => JSON.parse(localStorage.getItem(REFUSED_KEY) || '[]'));
  const [lastSale, setLastSale] = useState(null);
  const inputRef = useRef(null);
  const lastLineRef = useRef(null);
  const listRef = useRef(null);
  const qtyRef = useRef({ before: 0, keys: '' }); // what is typed in a quantity
  const lastCharRef = useRef(0); // when the last character was typed, to recognize a scanner

  const focusCode = useCallback(() => setTimeout(() => inputRef.current?.focus(), 0), []);
  const closeSheet = useCallback(() => { setSheet(null); focusCode(); }, [focusCode]);

  useEffect(() => { if (desk) focusCode(); }, [desk, focusCode]);

  useEffect(() => {
    const q = query(collection(db, 'drafts'), where('status', 'in', ['suspended', 'saved']));
    return onSnapshot(q, snap => {
      setHolds(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || Infinity) - (a.createdAt?.seconds || Infinity)));
    }, err => console.error(err));
  }, []);

  // "Reprendre" from the Commandes page
  useEffect(() => {
    const draft = location.state?.resumeDraft;
    if (!draft) return;
    loadDraft(draft);
    deleteDoc(doc(db, 'drafts', draft.id)).catch(console.error);
    navigate('.', { replace: true, state: {} });
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Modifier" from the Ventes page
  useEffect(() => {
    const draft = location.state?.editSale;
    if (!draft) return;
    navigate('.', { replace: true, state: {} });
    if (cart.length) { toast(editing ? `Terminez d'abord la vente ${editing.sale.saleNumber}` : 'Terminez ou mettez en attente la vente en cours', 'error'); return; }
    loadDraft(draft);
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Totals ───
  const subtotal = cents(cart.reduce((s, i) => s + lineTotal(i), 0));
  const discount = subtotal > 0 ? Math.min(Math.max(0, num(remiseGlobalDH)), subtotal) : 0;
  const total = cents(subtotal - discount);
  const received = montantRecu === '' ? Math.max(total, 0) : num(montantRecu);
  const change = cents(received - total);
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const bundle = useMemo(() => packInCart(cart, products, p => getPrice(p).price), [cart, products]);
  const incomplete = cart.filter(i => piecesLeft(byId.get(i.productId), i).length);
  const money = editing && moneyOf(editing.sale, total);

  const saved = cents(cart.reduce((s, i) => s + (i.oldPrice && signOf(i) > 0 ? (i.oldPrice - i.priceSell) * i.qty : 0), 0));

  // ─── Adding items ───
  function add(item) {
    addToCart(item);
    const key = lineKey(item);
    lastLineRef.current = key;
    setFlash(f => ({ key, id: (f?.id || 0) + 1 }));
    setLastSale(null);
    // A book never sold alone: what is still to scan.
    const product = item.piece && byId.get(item.productId);
    const line = product && cart.find(i => lineKey(i) === key);
    const left = product ? piecesLeft(product, scanPiece(line || { qty: 0 }, item.piece.i, item.piece.n)) : [];
    setMessage(left.length ? { text: `${item.name} : scannez aussi ${left.join(' et ')}`, more: true } : { text: `${item.name}${item.variantLabel ? ` ${item.variantLabel}` : ''} ajouté` });
  }

  useEffect(() => {
    if (!flash) return;
    listRef.current?.querySelector(`[data-key="${CSS.escape(flash.key)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [flash]);

  const lineOf = (product, { variant, lot } = {}) => {
    const now = getPrice(product, variant);
    return {
      productId: product.id,
      variantId: variant?.id || null,
      name: product.name,
      variantLabel: variant?.label || '',
      barcode: lot?.code || variant?.barcode || product.codes?.[0] || product.barcode || '',
      priceSell: lot?.price ?? now.price,
      oldPrice: lot ? null : now.oldPrice,
      units: lot?.quantity || 1,
      unitLabel: lot?.name || '',
      image: variant?.image || product.mainImage || '',
      ...(isMade(product) && { made: true, components: pickInside(product, byId) }),
    };
  };
  function addProduct(product, how = {}) {
    add({ ...lineOf(product, how), ...(how.piece !== undefined && { piece: { i: how.piece, n: product.pieces.length } }) });
  }

  function addService(service) {
    setSheet(null);
    add({ serviceId: service.id, productId: null, variantId: null, name: service.name, variantLabel: '', barcode: service.code || '', tiers: service.tiers, priceSell: tierPrice(service.tiers, 1), oldPrice: null, units: 1, unitLabel: '', image: '', note: '' });
    focusCode();
  }

  // A collection of stories: which title, or the whole pack (one of each).
  function openSeries(s) {
    if (!titlesOf(s, products).length) { setMessage({ text: `${s.name} n'a pas encore de titre`, error: true }); closeSheet(); return; }
    setSheet({ series: s });
  }
  function addPack(s) {
    const pack = packOf(s, titlesOf(s, products));
    add({ productId: null, packId: s.id, variantId: null, name: packName(s), variantLabel: '', barcode: s.codes?.[0] || '', priceSell: pack.price, oldPrice: null, units: 1, unitLabel: '', image: '', components: pack.components.map(c => ({ productId: c.productId, quantity: 1 })) });
  }

  // Colors at the same price don't matter at the counter: only ask when the
  // price changes, or when each color is counted apart.
  async function pricesToAsk(product) {
    if (!product.hasVariants) return null;
    let variants = variantBarcodeIndex.filter(v => v.productId === product.id);
    if (!variants.length) variants = await fetchVariants(product.id).catch(() => []);
    const price = v => getPrice(product, v).price;
    const apart = isCounted(product) && product.stockByVariant === true;
    return variants.length < 2 || (!apart && variants.every(v => price(v) === price(variants[0]))) ? null : variants;
  }
  // One or several: the ones to ask about come one after the other.
  async function chooseMany(list) {
    setSheet(null);
    const ask = [];
    for (const product of list) {
      const variants = await pricesToAsk(product);
      if (variants) ask.push({ product, variants }); else addProduct(product);
    }
    if (list.length - ask.length > 1) setMessage({ text: `${list.length - ask.length} articles ajoutés` });
    askNext(ask);
  }
  const askNext = ([first, ...rest]) => { if (first) setSheet({ ...first, rest }); else closeSheet(); };
  const choose = product => chooseMany([product]);
  const addHit = hit => { if (hit.variant || hit.lot || hit.piece !== undefined) addProduct(hit.product, hit); else choose(hit.product); };

  // One article: it is added at once. Several with the same code: which one?
  function addHits(hits, q) {
    if (hits.length === 1) { addHit(hits[0]); return; }
    setFindText(q);
    setSheet({ find: hits });
  }
  function pickHit(product) {
    const hit = sheet.find.find(h => h.product.id === product.id) || { product };
    closeSheet();
    addHit(hit);
  }

  async function enterCode(e) {
    e.preventDefault();
    const q = code.trim();
    if (!q) return;
    setCode('');
    const service = findService(services, q);
    if (service) { addService(service); return; }
    const set = findSeries(series, q);
    if (set) { openSeries(set); return; }
    const hits = allByCode(q, products, variantBarcodeIndex);
    if (hits.length) { addHits(hits, q); return; }
    // Right after an item, a short number is its quantity: cca5 ⏎ 12 ⏎
    const line = cart.find(i => lineKey(i) === lastLineRef.current);
    // Copies go up to 4 numbers.
    if ((line?.serviceId ? /^\d{1,4}$/ : /^\d{1,3}$/).test(q) && Number(q) > 0 && line) {
      setQty(lastLineRef.current, Number(q));
      setFlash(f => ({ key: lastLineRef.current, id: (f?.id || 0) + 1 }));
      setMessage({ text: `${line.name} : ${Number(q)}${line.tiers && !line.priceTyped ? `, ${formatPrice(tierPrice(line.tiers, Number(q)))} pièce` : ''}` });
      return;
    }
    // The number of a bag, from the client's ticket
    if (/^\d{4}$/.test(q)) {
      const taken = await getDoc(doc(db, 'counters', numberKey(currentSchoolYear(), Number(q)))).catch(() => null);
      if (taken?.data()?.bagId) { navigate(`/admin/preparations/${taken.data().bagId}`); return; }
    }
    // The end of a barcode
    const ends = allByEnd(q, products, variantBarcodeIndex);
    if (ends.length) { addHits(ends, q); return; }
    // A name
    if (/[^\d]/.test(q) && (!/\d/.test(q) || searchProducts(q, products).length > 0)) {
      setFindText(q);
      setSheet('find');
      return;
    }
    beep();
    setMissing(q);
  }

  // A scan made while the cursor is in a quantity: "3" typed by hand, then the
  // code. The quantity keeps what was typed and the article is added.
  function leaveQty(key) {
    const { before, keys } = qtyRef.current;
    qtyRef.current = { before: 0, keys: '' };
    if (keys.length >= 8) {
      const n = [0, 1, 2, 3].find(k => findCode(keys.slice(k)));
      setQty(key, n ? Math.max(1, Number(keys.slice(0, n))) : before);
      if (n === undefined) { beep(); setMissing(keys); } else { addHits(allByCode(keys.slice(n), products, variantBarcodeIndex), keys.slice(n)); }
    }
    focusCode();
  }

  // A scan always lands in the code field, wherever the last click was.
  useEffect(() => {
    const onKey = e => {
      if (e.key.length === 1) lastCharRef.current = Date.now();
      // A scan made while the alert is open must neither close it unseen nor
      // pile up in the field behind it.
      if (missing) {
        if (e.key === 'Enter') { e.preventDefault(); beep(); }
        if (e.key === 'F5' || e.key.length === 1) e.preventDefault();
        if (e.key === 'Escape') { setMissing(''); focusCode(); }
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        if (!document.querySelector('.caisse-sheet')) payRef.current();
        return;
      }
      const el = e.target;
      const typing = el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
      if (typing || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return;
      if (document.querySelector('.caisse-sheet')) return;
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [missing, focusCode]);

  // ─── Paying ───
  function openPay() {
    if (editing) {
      if (!cart.length) { setMessage({ text: 'Pour tout enlever, choisissez « Rembourser » ou « Effacer » dans Ventes.', error: true }); return; }
      if (isAccount(editing.sale) && !selectedClient) { setMessage({ text: "Une vente sur le compte a besoin d'un client", error: true }); return; }
      setSheet('edit');
      return;
    }
    if (!cart.length) { setMessage({ text: 'Scannez un article avant d\'encaisser', error: true }); return; }
    if (total > 0 && change < 0) {
      setMessage({ text: `Il manque ${formatPrice(-change)}. Pour payer plus tard, choisissez « Sur le compte ».`, error: true });
      return;
    }
    setSheet('pay');
  }
  const payRef = useRef(openPay);
  useEffect(() => { payRef.current = openPay; });

  function openAccount() {
    if (!cart.length) { setMessage({ text: 'Scannez un article avant', error: true }); return; }
    setPaidNow('');
    setSheet(selectedClient ? 'account' : 'client-account');
  }

  function forgetRefused() {
    localStorage.removeItem(REFUSED_KEY);
    setRefused([]);
  }

  // What a new sale and a changed one save the same way.
  const whatIsSold = () => ({
    clientId: selectedClient?.id || null,
    clientName: selectedClient?.name || 'CLIENT COMPTOIR',
    clientPhone: selectedClient?.phone || '',
    clientICE: selectedClient?.ice || '',
    clientType: selectedClient?.type || 'retail',
    subtotal,
    discountAmount: discount,
    discountPercent: subtotal > 0 ? cents((discount / subtotal) * 100) : 0,
    total,
    itemsCount: count,
  });
  const soldItems = saleId => cart.map(i => ({
    saleId,
    productId: i.productId,
    variantId: i.variantId || null,
    ...(i.serviceId && { serviceId: i.serviceId }),
    ...(i.packId && { packId: i.packId, components: i.components }),
    ...(i.made && { made: true, components: i.components }),
    ...(i.priceTyped && { priceTyped: true }), // changed by hand for this sale
    name: i.name + (i.unitLabel || i.note ? ` (${i.unitLabel || i.note})` : ''),
    variantLabel: i.variantLabel || '',
    barcode: i.barcode || '',
    kind: i.kind || 'sale',
    quantity: signOf(i) * i.qty,
    units: i.units || 1,
    unitPrice: i.priceSell,
    ...(i.oldPrice && { regularPrice: i.oldPrice }), // sold on promotion
    discountPercent: i.remise || 0,
    totalPrice: lineTotal(i),
  }));
  const ticketItems = items => items.map(i => ({ code: i.barcode, name: i.name, variantLabel: i.variantLabel, kindLabel: KIND_LABELS[i.kind] || (i.regularPrice ? 'PROMO' : ''), qty: Math.abs(i.quantity), unitPrice: i.unitPrice, totalPrice: i.totalPrice }));

  async function saveChanges({ print }) {
    if (saving) return;
    if (!navigator.onLine) { toast('Il faut internet pour modifier une vente', 'error'); return; }
    setSaving(true);
    try {
      const items = soldItems(editing.sale.id);
      const sale = await saveEdit(editing, whatIsSold(), items);
      const ticket = { ...sale, ticketNumber: sale.saleNumber, date: new Date(sale.createdAt.seconds * 1000), items: ticketItems(items) };
      setLastSale({ client: selectedClient, sale, ticket, change: Math.abs(money.cash), total, due: sale.dueAmount, queued: false, edited: true, ask: money.cash > 0 });
      setMessage(null);
      clearCart();
      lastLineRef.current = null;
      closeSheet();
      if (print) printTickets(saleCopies(ticket));
    } catch (err) {
      console.error(err);
      toast(err.message === 'changed' ? 'Cette vente a changé entre-temps. Abandonnez et ouvrez-la à nouveau.' : err.code === 'permission-denied' ? "Ce compte n'a pas le droit de modifier une vente" : "Ce n'est pas enregistré. Réessayez.", 'error');
    } finally {
      setSaving(false);
    }
  }

  function dropChanges() {
    if (!window.confirm(`Abandonner ? La vente ${editing.sale.saleNumber} reste comme avant.`)) return;
    clearCart();
    lastLineRef.current = null;
    setMessage({ text: "Rien n'a été changé" });
    focusCode();
  }

  async function saveSale({ print, onAccount = false }) {
    if (saving) return;
    const paid = onAccount ? Math.min(num(paidNow), Math.max(total, 0)) : total;
    const due = cents(total - paid);
    setSaving(true);
    try {
      const number = await nextTicketNumber(desk);
      const batch = writeBatch(db);
      const saleRef = doc(collection(db, 'sales'));
      const sale = {
        saleNumber: number,
        desk,
        cashierName: userData?.displayName || user?.email || '',
        ...whatIsSold(),
        paymentMethod: 'Espèce',
        paymentStatus: due === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        paidAmount: paid,
        dueAmount: due,
        amountReceived: onAccount ? paid : received,
        change: onAccount ? 0 : Math.max(0, change),
        status: 'completed',
        source: 'pos',
      };
      batch.set(saleRef, { ...sale, createdAt: serverTimestamp() });

      const items = soldItems(saleRef.id);
      items.forEach(i => batch.set(doc(collection(db, 'sales', saleRef.id, 'saleItems')), i));

      for (const kind of ['sale', 'return', 'brought']) {
        const lines = toStockLines(items.filter(i => i.kind === kind), -1);
        if (lines.length) moveStock(batch, lines, { type: kind, refId: saleRef.id, ref: number, note: selectedClient?.name || '' });
      }
      if (selectedClient?.id) {
        batch.update(doc(db, 'clients', selectedClient.id), {
          totalSpent: increment(total), totalOrders: increment(1), lastPurchaseAt: serverTimestamp(),
        });
      }

      const result = await commitSale(batch, {
        onSent: () => setWaiting(n => Math.max(0, n - 1)),
        onRefused: () => {
          setWaiting(n => Math.max(0, n - 1));
          setRefused(list => {
            const next = [...list, number];
            localStorage.setItem(REFUSED_KEY, JSON.stringify(next));
            return next;
          });
        },
      });
      if (result === 'queued') setWaiting(n => n + 1);

      const ticket = {
        ...sale,
        ticketNumber: number,
        date: new Date(),
        items: ticketItems(items),
      };
      setLastSale({ client: selectedClient, sale: { ...sale, id: saleRef.id }, ticket, change: sale.change, total, due, queued: result === 'queued' });
      setMessage(null);
      clearCart();
      lastLineRef.current = null;
      closeSheet();
      if (print) printTickets(saleCopies(ticket));
    } catch (err) {
      console.error(err);
      toast(err.code === 'permission-denied' ? "Ce compte n'a pas le droit d'encaisser" : "La vente n'a pas été enregistrée. Réessayez.", 'error');
    } finally {
      setSaving(false);
    }
  }

  // ─── On hold ───
  async function hold() {
    if (!cart.length) { setSheet('holds'); return; }
    const draft = {
      cart: cart.map(i => ({
        productId: i.productId, variantId: i.variantId || null, name: i.name, variantLabel: i.variantLabel || '',
        barcode: i.barcode || '', priceSell: i.priceSell, oldPrice: i.oldPrice || null, qty: i.qty, units: i.units || 1, unitLabel: i.unitLabel || '',
        kind: i.kind || 'sale', remise: i.remise || 0, image: i.image || '',
        usualPrice: i.usualPrice ?? i.priceSell, usualOld: i.usualOld || null, priceTyped: !!i.priceTyped,
        ...(i.serviceId && { serviceId: i.serviceId, tiers: i.tiers, note: i.note || '' }),
        ...(i.packId && { packId: i.packId, components: i.components }),
        ...(i.made && { made: true, components: i.components }),
        ...(i.got && { got: i.got }),
      })),
      clientId: selectedClient?.id || null,
      clientName: selectedClient?.name || 'CLIENT COMPTOIR',
      clientPhone: selectedClient?.phone || '',
      clientICE: selectedClient?.ice || '',
      clientType: selectedClient?.type || 'retail',
      remiseGlobalDH, payType: 'Espèce', montantRecu, subtotal, total, desk, status: 'suspended', createdAt: serverTimestamp(),
    };
    // Kept on this computer at once, sent when it can be.
    setDoc(doc(collection(db, 'drafts')), draft).catch(err => {
      console.error(err);
      toast("La vente en attente n'a pas été enregistrée", 'error');
    });
    clearCart();
    setMessage({ text: 'Vente mise en attente' });
    focusCode();
  }

  function resume(draft) {
    if (cart.length) { toast('Terminez ou mettez en attente la vente en cours', 'error'); return; }
    loadDraft(draft);
    deleteDoc(doc(db, 'drafts', draft.id)).catch(console.error);
    setMessage({ text: `Vente de ${draft.clientName} reprise` });
    closeSheet();
  }

  if (!desk && !editing) return <DeskChoice onPick={n => { saveDesk(n); setDesk(n); }} />;

  return (
    <div className="h-full bg-[#F3F6FB] text-[#14213D] overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row">
      {/* ═══ Items ═══ */}
      <div className="flex-1 min-w-0 min-h-[420px] lg:min-h-0 p-4 lg:p-6 flex flex-col gap-3">
        {refused.length > 0 && (
          <div role="alert" className="bg-[#B3261E] text-white rounded-xl px-4 py-3 flex items-center gap-4 text-[16px] font-extrabold">
            <span className="flex-1">Refusé par le serveur, à refaire : {refused.join(', ')}</span>
            <button onClick={forgetRefused} className="underline h-11">C'est fait</button>
          </div>
        )}
        {waiting > 0 && <p role="status" className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">{waiting} vente{waiting > 1 ? 's' : ''} à envoyer. Gardez cette page ouverte jusqu'au retour d'internet.</p>}

        {editing && (
          <div role="status" className="bg-[#FFC107] rounded-xl pl-4 pr-2 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex-1 min-w-[200px] text-[17px] font-black">Vous modifiez la vente {editing.sale.saleNumber}</span>
            <button onClick={dropChanges} className="press min-h-11 px-3 text-[16px] font-extrabold underline">Abandonner</button>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <form onSubmit={enterCode} className="flex-[1_1_280px] min-w-0 flex items-center gap-3 bg-white border-2 border-[#0D47A1] rounded-xl pl-4 pr-2 h-[60px]">
            <BarcodeIcon className="w-7 h-6 text-[#0D47A1] shrink-0" />
            <input ref={inputRef} value={code} onChange={e => setCode(e.target.value)} placeholder="Scanner, ou code puis quantité" aria-label="Code" autoComplete="off" spellCheck={false} className="flex-1 min-w-0 h-11 bg-transparent text-[19px] font-bold outline-none placeholder:text-[#52617A] placeholder:font-semibold" />
            <button type="button" onClick={() => { setFindText(code); setCode(''); setSheet('find'); }} className="press h-11 px-4 rounded-lg bg-[#0D47A1] text-white font-extrabold text-[15px] flex items-center gap-2 shrink-0" aria-label="Chercher un article"><Search size={18} /><span className="hidden sm:inline">Chercher</span></button>
          </form>
          <button disabled={!!editing && paidLater(editing.sale)} title={editing && paidLater(editing.sale) ? 'Déjà payée sur sa fiche : le client ne change pas' : undefined} onClick={() => setSheet('client')} className="press h-[60px] disabled:opacity-60 px-5 rounded-xl border border-[#C9D5E8] bg-white text-[17px] font-extrabold flex items-center gap-2.5 max-w-full">
            <User size={21} className="text-[#0D47A1] shrink-0" /><span className="truncate max-w-[220px]">{selectedClient?.name || 'Client comptoir'}</span>
          </button>
          <button onClick={() => navigate('/admin/preparations', { state: { new: true } })} className="press h-[60px] px-5 rounded-xl border border-[#C9D5E8] bg-white text-[17px] font-extrabold flex items-center gap-2.5"><Backpack size={21} className="text-[#0D47A1] shrink-0" /> Sac</button>
        </div>

        {services.length > 0 && (
          <div aria-label="Services" role="group" className="flex gap-2 overflow-x-auto shrink-0 -my-1 py-1">
            {services.map(s => <button key={s.id} onClick={() => addService(s)} className="press shrink-0 h-12 px-4 rounded-xl bg-[#DCE8FA] text-[#0D47A1] text-[16px] font-extrabold whitespace-nowrap">{s.name}</button>)}
          </div>
        )}

        <p role="status" className={`min-h-6 text-[16px] font-extrabold ${message?.error ? 'text-[#B3261E]' : message?.more ? 'text-[#A33B00]' : 'text-[#1B6B3A]'}`}>{message?.text}</p>

        {bundle && (
          <button onClick={() => { makePack(bundle, lineOf(bundle.product)); setMessage({ text: `${bundle.product.name} : prix du pack` }); focusCode(); }} className="press shrink-0 min-h-14 rounded-xl bg-[#FFF1C2] px-4 py-2 flex items-center gap-4 text-left text-[16px] font-extrabold">
            <span className="flex-1"><bdi>{bundle.product.name}</bdi> est complet</span><span className="shrink-0 rounded-lg bg-[#FFC107] px-3.5 h-10 inline-flex items-center font-black">Prix du pack, {formatPrice(bundle.saved)} de moins</span>
          </button>
        )}

        <section aria-label="Articles" ref={listRef} className="flex-1 min-h-0 bg-white rounded-2xl overflow-auto flex flex-col">
          {cart.length > 0 ? (
            <table className="w-full min-w-[600px] text-[16px]">
              <thead className="sticky top-0 bg-white z-[1]">
                <tr className="text-left text-[14px] text-[#52617A]">
                  <th scope="col" className="font-bold px-5 py-3.5">Article</th>
                  <th scope="col" className="font-bold px-2 py-3.5 text-right">Restera</th>
                  <th scope="col" className="font-bold px-2 py-3.5 text-center">Quantité</th>
                  <th scope="col" className="font-bold px-2 py-3.5 text-right">Total</th>
                  <th scope="col" className="px-2"><span className="sr-only">Supprimer</span></th>
                </tr>
              </thead>
              <tbody>
                {cart.map((i, n) => {
                  const key = lineKey(i);
                  const product = products.find(p => p.id === i.productId);
                  const minus = signOf(i) < 0;
                  // One title leaves with its line and with each pack that holds it.
                  const takenOf = id => cart.reduce((s, c) => s + (c.components ? c.components.reduce((t, x) => t + (x.productId === id ? x.quantity || 1 : 0), 0) : c.productId === id ? 1 : 0) * signOf(c) * c.qty * (c.units || 1), 0);
                  const inPack = i.components?.map(c => products.find(p => p.id === c.productId));
                  const left = inPack ? Math.min(...inPack.map((p, k) => Math.floor(((p?.totalStock ?? 0) - takenOf(p?.id)) / (i.components[k].quantity || 1)))) : (product?.totalStock ?? 0) - takenOf(i.productId);
                  const toScan = piecesLeft(product, i);
                  // Several articles do for one place in the pack (the size of the spirale).
                  const sizes = i.made ? insideOf(product, byId).map((m, at) => ({ at, choices: m.choices })).filter(m => m.choices.length > 1 && i.components[m.at]) : [];
                  return (
                    <tr key={key + (flash?.key === key ? flash.id : '')} data-key={key} className={`border-t border-[#E4EAF4] ${flash?.key === key ? 'line-land' : ''} ${minus ? 'bg-[#FFF6DA]' : ''}`}>
                      <td className="px-5 py-3">
                        <div className="font-extrabold leading-tight">{i.name}{i.variantLabel && ` ${i.variantLabel}`}{i.note && <span className="text-[#52617A]"> ({i.note})</span>}</div>
                        {i.oldPrice && <PromoTag price={i.priceSell} oldPrice={i.oldPrice} />}
                        {toScan.length > 0 && <div className="mt-1 text-[15px] font-black text-[#A33B00]">Scannez aussi : <bdi>{toScan.join(', ')}</bdi></div>}
                        {sizes.map(m => (
                          <select key={m.at} value={i.components[m.at].productId} onChange={e => { setInside(n, m.at, e.target.value); focusCode(); }} aria-label={`Dans ${i.name}`} className="mt-1.5 h-11 max-w-full rounded-lg px-2 border border-[#C9D5E8] bg-white text-[15px] font-extrabold text-[#0D47A1]">
                            {m.choices.map(p => <option key={p.id} value={p.id}>{p.name}{isCounted(p) ? ` (${p.totalStock ?? 0})` : ''}</option>)}
                          </select>
                        ))}
                        <div className="flex flex-wrap items-center gap-x-3 text-[14px] font-bold text-[#52617A] mt-1">
                          <span>{[i.barcode, i.unitLabel].filter(Boolean).join(' · ')}</span>
                          {i.serviceId || isManager
                            ? <button onClick={() => setSheet({ line: n })} aria-label={`Changer le prix de ${i.name}`} className="press h-9 px-2.5 rounded-lg border border-[#C9D5E8] bg-white text-[#14213D] font-extrabold tabular-nums inline-flex items-center gap-1.5">{formatPrice(i.priceSell)} <Pencil size={14} className="text-[#0D47A1]" /></button>
                            : !i.oldPrice && <span>{formatPrice(i.priceSell)}</span>}
                          {!i.serviceId && <select value={i.kind || 'sale'} onChange={e => { setKind(n, e.target.value); lastLineRef.current = lineKey({ ...i, kind: e.target.value }); focusCode(); }} aria-label={`Type de ligne pour ${i.name}`} className={`h-9 rounded-lg px-2 font-extrabold border ${minus ? 'bg-[#FFC107] border-[#FFC107] text-[#14213D]' : 'bg-white border-[#C9D5E8] text-[#52617A]'}`}>
                            <option value="sale">Vente</option>
                            <option value="return">Retour</option>
                            <option value="brought">Reçu du client</option>
                          </select>}
                        </div>
                      </td>
                      <td className={`px-2 py-3 text-right font-extrabold tabular-nums ${product && isCounted(product) && left <= (product.lowStockThreshold ?? 3) ? 'text-[#A33B00]' : 'text-[#52617A]'}`}>{i.serviceId ? '' : inPack ? (inPack.every(p => isCounted(p)) ? left : '?') : product && isCounted(product) ? left : '?'}</td>
                      <td className="px-2 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button aria-label="Retirer un" onClick={() => { changeQty(n, -1); focusCode(); }} className="press w-11 h-11 rounded-[10px] bg-[#EAF0FA] text-[#0D47A1] text-[22px] font-extrabold">−</button>
                          <input inputMode="numeric" value={i.qty} aria-label={`Quantité de ${i.name}`} onFocus={e => { qtyRef.current = { before: i.qty, keys: '' }; e.target.select(); }} onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, '')); if (v > 0) setQty(key, Math.min(v, 9999)); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); leaveQty(key); } else if (/^\d$/.test(e.key)) qtyRef.current.keys += e.key; }} className="w-16 h-11 rounded-[10px] text-center text-[18px] font-extrabold tabular-nums bg-transparent outline-none focus:bg-white focus:ring-2 focus:ring-[#0D47A1]" />
                          <button aria-label="Ajouter un" onClick={() => { changeQty(n, 1); focusCode(); }} className="press w-11 h-11 rounded-[10px] bg-[#EAF0FA] text-[#0D47A1] text-[22px] font-extrabold">+</button>
                        </div>
                      </td>
                      <td className="px-2 py-3 text-right text-[18px] font-black tabular-nums whitespace-nowrap">{plain(lineTotal(i))}</td>
                      <td className="pr-3 py-3 text-right"><button aria-label={`Supprimer ${i.name}`} onClick={() => { removeItem(n); focusCode(); }} className="press w-11 h-11 rounded-[10px] text-[#52617A] hover:text-[#B3261E] inline-grid place-items-center"><Trash2 size={20} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : lastSale ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="text-[18px] font-extrabold text-[#52617A]">{lastSale.edited && lastSale.due ? (lastSale.due < 0 ? 'Avoir du client' : 'Reste à payer') : lastSale.ask ? 'À demander au client' : lastSale.edited ? 'À rendre' : lastSale.due ? 'Sur le compte' : lastSale.total < 0 ? 'À donner au client' : 'À rendre'}</div>
              <div className="done-pop text-[64px] leading-none font-black tracking-tight tabular-nums">{plain(Math.abs(lastSale.due) || (!lastSale.edited && lastSale.total < 0 ? -lastSale.total : lastSale.change))}<span className="text-[24px] ml-2">DH</span></div>
              <div className="text-[16px] font-bold text-[#52617A]">Ticket {lastSale.ticket.ticketNumber}{lastSale.queued ? ', gardé ici jusqu\'au retour d\'internet' : lastSale.edited ? ' modifié' : ' enregistré'}</div>
              <div className="flex flex-wrap justify-center gap-2.5 mt-2">
                <button onClick={() => { printTickets(saleCopies(lastSale.ticket)); focusCode(); }} className="press h-12 px-5 rounded-xl border border-[#C9D5E8] font-extrabold text-[16px] flex items-center gap-2"><Printer size={19} /> Imprimer le ticket</button>
                <button onClick={() => { printBon(lastSale.ticket, lastSale.client); focusCode(); }} className="press h-12 px-5 rounded-xl border border-[#C9D5E8] font-extrabold text-[16px] flex items-center gap-2"><Printer size={19} /> Bon A4</button>
                {isManager && !lastSale.queued && lastSale.total > 0 && !lastSale.invoice && <button onClick={() => setSheet('invoice')} className="press h-12 px-5 rounded-xl border border-[#C9D5E8] font-extrabold text-[16px] flex items-center gap-2"><FileText size={19} /> Facture</button>}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3.5 p-8 text-center">
              <BooksDrawing />
              <div className="text-[21px] font-black">Prêt pour le prochain client</div>
              <div className="text-[16px] font-semibold text-[#52617A]">Scannez un article pour commencer.</div>
            </div>
          )}
        </section>
      </div>

      {/* ═══ Payment ═══ */}
      <aside aria-label="Paiement" className="lg:w-[320px] shrink-0 bg-white p-5 lg:p-6 flex flex-col gap-4 lg:overflow-y-auto">
        <div className="flex justify-between items-center text-[16px] font-bold text-[#52617A]">
          <span>{count} article{count > 1 ? 's' : ''}</span><span className="tabular-nums">{plain(subtotal)}</span>
        </div>
        {saved > 0 && <div className="flex justify-between items-center text-[16px] font-extrabold text-[#B3261E]"><span>Économie promo</span><span className="tabular-nums">{plain(saved)}</span></div>}
        {isManager && (
          <label className="flex justify-between items-center text-[16px] font-bold text-[#52617A]">
            Remise (DH)
            <input inputMode="decimal" value={remiseGlobalDH || ''} onChange={e => setRemiseGlobalDH(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" className="w-[104px] h-11 rounded-[10px] border border-[#C9D5E8] px-3 text-right text-[18px] font-extrabold text-[#14213D] outline-none focus:border-[#0D47A1]" />
          </label>
        )}
        <div className="border-t border-[#E4EAF4] pt-4">
          <div className="text-[16px] font-bold text-[#52617A]">{editing ? 'Nouveau total' : total < 0 ? 'À donner au client' : 'Total à payer'}</div>
          <div className="text-[50px] leading-[1.1] font-black tracking-tight tabular-nums whitespace-nowrap">{plain(Math.abs(total))}<span className="text-[21px] ml-1.5 tracking-normal">DH</span></div>
        </div>
        {editing && (
          <div className="flex flex-col gap-3">
            <div className="flex justify-between text-[16px] font-bold text-[#52617A]"><span>Avant</span><span className="tabular-nums">{plain(editing.sale.total)}</span></div>
            {isAccount(editing.sale) && <div className="flex justify-between text-[16px] font-bold text-[#52617A]"><span>Déjà payé</span><span className="tabular-nums">{plain(money.fields.paidAmount)}</span></div>}
            <EditMoney money={money} account={isAccount(editing.sale)} />
          </div>
        )}
        {!editing && total >= 0 && (
          <>
            <label className="flex flex-col gap-1.5 text-[16px] font-bold text-[#52617A]">
              Montant reçu
              <input inputMode="decimal" value={montantRecu} onChange={e => setMontantRecu(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={plain(total)} className="h-14 rounded-xl border border-[#C9D5E8] px-4 text-[22px] font-extrabold text-[#14213D] placeholder:text-[#8393AC] outline-none focus:border-[#0D47A1]" />
            </label>
            <div className={`rounded-xl px-4 py-3.5 flex justify-between items-baseline font-extrabold ${change < 0 ? 'bg-[#FBE3E1] text-[#8C1D18]' : 'bg-[#FFF6DA]'}`}>
              <span className="text-[16px]">{change < 0 ? 'Il manque' : 'À rendre'}</span><span className="text-[24px] tabular-nums">{plain(Math.abs(change))} DH</span>
            </div>
          </>
        )}
        <div className="mt-auto flex flex-col gap-2.5">
          {!editing && <div className="grid grid-cols-2 gap-2.5">
            <button onClick={hold} className="press h-[52px] rounded-xl border border-[#C9D5E8] font-extrabold text-[15px] flex items-center justify-center gap-1.5"><Pause size={17} />{cart.length ? 'En attente' : `Reprendre (${holds.length})`}</button>
            <button onClick={openAccount} className="press h-[52px] rounded-xl border border-[#C9D5E8] font-extrabold text-[15px]">Sur le compte</button>
          </div>}
          <button onClick={openPay} className="press h-[68px] rounded-2xl bg-[#FFC107] text-[20px] font-black">{editing ? 'Enregistrer' : total < 0 ? 'Rembourser' : 'Encaisser'} · F5</button>
          {desk && <button onClick={() => { if (window.confirm('Changer le numéro de cet ordinateur ?')) setDesk(null); }} className="h-9 text-[14px] font-bold text-[#52617A] underline">Poste {desk}</button>}
        </div>
      </aside>

      {/* ═══ Sheets ═══ */}
      {sheet === 'find' && <FindProduct initial={findText} services={services} series={series} onPick={choose} onMany={chooseMany} onService={addService} onSeries={openSeries} onClose={closeSheet} />}
      {sheet?.find && <FindProduct initial={findText} among={sheet.find.map(h => h.product)} services={services} series={series} onPick={pickHit} onMany={chooseMany} onService={addService} onSeries={openSeries} onClose={closeSheet} />}
      {cart[sheet?.line] && <PriceSheet line={cart[sheet.line]} onSave={v => { const old = cart[sheet.line]; editLine(sheet.line, v); if (lineKey(old) === lastLineRef.current) lastLineRef.current = lineKey({ ...old, note: old.serviceId ? v.note : '' }); closeSheet(); }} onClose={closeSheet} />}
      {sheet?.product && <ChooseVariant key={sheet.product.id} product={sheet.product} variants={sheet.variants} onPick={v => { addProduct(sheet.product, { variant: v }); askNext(sheet.rest); }} onClose={() => askNext(sheet.rest)} />}
      {sheet?.series && <StoryPicker series={sheet.series} products={products} onTitle={addProduct} onPack={() => addPack(sheet.series)} onClose={closeSheet} />}
      {(sheet === 'client' || sheet === 'client-account') && (
        <ClientPicker
          allowNone={sheet === 'client'}
          onPick={c => { setSelectedClient(c); if (sheet === 'client-account') setSheet('account'); else closeSheet(); }}
          onClose={closeSheet}
        />
      )}
      {sheet === 'edit' && editing && (
        <Sheet title={`Modifier la vente ${editing.sale.saleNumber}`} onClose={closeSheet}>
          <div className="bg-[#F3F6FB] rounded-2xl p-5 flex flex-col gap-1">
            <div className="flex justify-between items-baseline text-[17px] font-bold"><span>Avant</span><span className="text-[22px] font-black tabular-nums">{formatPrice(editing.sale.total)}</span></div>
            <div className="flex justify-between items-baseline text-[17px] font-bold"><span>Maintenant</span><span className="text-[30px] font-black tabular-nums">{formatPrice(total)}</span></div>
          </div>
          <EditMoney money={money} account={isAccount(editing.sale)} />
          <button autoFocus disabled={saving} onKeyDown={e => { if (e.key === 'Enter' && Date.now() - lastCharRef.current < 200) e.preventDefault(); }} onClick={() => saveChanges({ print: true })} className="press h-16 rounded-2xl bg-[#FFC107] text-[20px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50"><Printer size={22} /> {saving ? 'Un instant...' : 'Enregistrer et imprimer'}</button>
          <button disabled={saving} onClick={() => saveChanges({ print: false })} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold disabled:opacity-50">Enregistrer sans ticket</button>
        </Sheet>
      )}
      {sheet === 'pay' && (
        <Sheet title={total < 0 ? 'Rembourser le client' : 'Confirmer la vente'} onClose={closeSheet}>
          <div className="bg-[#F3F6FB] rounded-2xl p-5 flex flex-col gap-1">
            <div className="flex justify-between items-baseline text-[17px] font-bold"><span>{total < 0 ? 'À donner' : 'Total'}</span><span className="text-[30px] font-black tabular-nums">{formatPrice(Math.abs(total))}</span></div>
            {total >= 0 && <div className="flex justify-between items-baseline text-[17px] font-bold"><span>À rendre</span><span className="text-[22px] font-black tabular-nums">{formatPrice(change)}</span></div>}
          </div>
          {incomplete.length > 0 && <p role="alert" className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Pas scanné : <bdi>{incomplete.map(i => `${piecesLeft(byId.get(i.productId), i).join(', ')} (${i.name})`).join(', ')}</bdi></p>}
          <button autoFocus disabled={saving} onKeyDown={e => { if (e.key === 'Enter' && Date.now() - lastCharRef.current < 200) e.preventDefault(); }} onClick={() => saveSale({ print: true })} className="press h-16 rounded-2xl bg-[#FFC107] text-[20px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50"><Printer size={22} /> {saving ? 'Un instant...' : 'Valider et imprimer'}</button>
          <button disabled={saving} onClick={() => saveSale({ print: false })} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold disabled:opacity-50">Valider sans ticket</button>
        </Sheet>
      )}
      {sheet === 'account' && (
        <Sheet title={`Compte de ${selectedClient?.name}`} onClose={closeSheet}>
          <div className="flex justify-between items-baseline text-[17px] font-bold"><span>Total du bon</span><span className="text-[26px] font-black tabular-nums">{formatPrice(total)}</span></div>
          {total > 0 && <label className={labelCls}>Payé maintenant (DH)<input autoFocus inputMode="decimal" value={paidNow} onChange={e => setPaidNow(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" className={fieldCls} /></label>}
          <div className="bg-[#FFF6DA] rounded-xl px-4 py-3.5 flex justify-between items-baseline font-extrabold"><span className="text-[16px]">{total < 0 ? 'En sa faveur' : 'Restera à payer'}</span><span className="text-[24px] tabular-nums">{formatPrice(Math.abs(total - Math.min(num(paidNow), Math.max(total, 0))))}</span></div>
          <button disabled={saving} onClick={() => saveSale({ print: true, onAccount: true })} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50"><Printer size={22} /> {saving ? 'Un instant...' : 'Valider, 2 tickets'}</button>
          <button disabled={saving} onClick={() => saveSale({ print: false, onAccount: true })} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold disabled:opacity-50">Valider sans ticket</button>
        </Sheet>
      )}
      {sheet === 'invoice' && lastSale && <InvoiceSheet sales={[lastSale.sale]} onClose={closeSheet} onDone={invoice => setLastSale(s => s && { ...s, invoice })} />}
      {sheet === 'holds' && (
        <Sheet title="Ventes en attente" onClose={closeSheet}>
          {!holds.length && <p className="text-[17px] font-bold text-[#52617A] py-4">Aucune vente en attente.</p>}
          <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
            {holds.map(d => (
              <button key={d.id} onClick={() => resume(d)} className="press shrink-0 rounded-xl bg-[#F3F6FB] px-4 py-3 flex items-center gap-4 text-left">
                <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold">{d.clientName}</span><span className="block text-[14px] font-bold text-[#52617A] truncate">{(d.cart || []).map(i => i.name).join(', ')}</span></span>
                <span className="text-[17px] font-black tabular-nums shrink-0">{formatPrice(d.total)}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {missing && (
        <div className="caisse-sheet fixed inset-0 z-[80] bg-[#8C1D18]/80 grid place-items-center p-5">
          <section role="alertdialog" aria-modal="true" aria-label="Code introuvable" className="bg-white rounded-3xl p-7 w-full max-w-[460px] text-center flex flex-col gap-4">
            <h2 className="text-[26px] font-black text-[#B3261E]">Code introuvable</h2>
            <p className="text-[24px] font-black break-all">{missing}</p>
            <p className="text-[17px] font-semibold">Cet article n'a pas été ajouté.</p>
            <button onClick={() => { setMissing(''); focusCode(); }} className="press h-14 rounded-2xl bg-[#14213D] text-white text-[18px] font-extrabold">Compris</button>
            {isManager && <button onClick={() => navigate('/admin/produits', { state: { newCode: missing } })} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold">Créer ce produit</button>}
          </section>
        </div>
      )}
    </div>
  );
}
