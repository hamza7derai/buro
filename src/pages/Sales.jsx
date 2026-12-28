import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, deleteDoc, doc, getDocs, increment, limit, onSnapshot, orderBy, query, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore';
import { ChevronLeft, ChevronRight, FileText, Pencil, Printer, Search } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { signOf } from '../context/POSCartContext';
import Sheet from '../components/caisse/Sheet';
import { NotFoundDrawing } from '../components/Drawings';
import InvoiceSheet from '../components/invoices/InvoiceSheet';
import { soft, yellow } from '../components/orders/ui';
import Thumb from '../components/Thumb';
import { useToast } from '../components/Toast';
import { useBagActions } from '../hooks/useBags';
import { useClients } from '../hooks/useClients';
import { useMyDoc } from '../hooks/useMyDoc';
import { useProducts } from '../hooks/useProducts';
import { useServices } from '../hooks/useServices';
import { flat } from '../lib/codes';
import { editBlock, toCart } from '../lib/editSale';
import { formatPrice } from '../lib/pricing';
import { printBon } from '../components/invoices/printInvoice';
import { printTickets, saleCopies } from '../lib/printTickets';
import { saleDay } from '../lib/stats';
import { KIND_LABELS, toStockLines } from '../lib/stockMoves';
import Dot from '../components/Dot';
import Loading from '../components/Loading';

const FROM = { order: 'Site', bag: 'Sac' };
const KINDS = [['all', 'Tout'], ['pos', 'Caisse'], ['order', 'Site'], ['bag', 'Sacs'], ['due', 'Pas payées'], ['back', 'Retours']];
const isKind = {
  all: () => true, pos: s => !FROM[s.source], order: s => s.source === 'order', bag: s => s.source === 'bag',
  due: s => !!s.dueAmount && s.status !== 'refunded', back: s => s.status === 'refunded' || s.total < 0,
};
const dateOf = s => (s.createdAt?.seconds ? new Date(s.createdAt.seconds * 1000) : new Date());
const hour = s => dateOf(s).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const startOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const numberOf = s => (s.source === 'bag' && s.bagNumber ? `Sac ${String(s.bagNumber).padStart(4, '0')}` : s.saleNumber);
const count = n => `${n} article${Math.abs(n) > 1 ? 's' : ''}`;

function stateOf(s) {
  if (s.status === 'refunded') return ['Remboursée', '#B3261E'];
  if (s.dueAmount) return [s.dueAmount < 0 ? `Avoir ${formatPrice(-s.dueAmount)}` : `Reste ${formatPrice(s.dueAmount)}`, '#A33B00'];
  return s.total < 0 ? ['Retour', '#52617A'] : null;
}

function SaleSheet({ sale, onClose, onInvoice }) {
  const { isAdmin, isManager } = useAuth();
  const { products, moveStock } = useProducts();
  const { clients } = useClients();
  const { services } = useServices();
  const navigate = useNavigate();
  const { saleErased } = useBagActions();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    getDocs(collection(db, 'sales', sale.id, 'saleItems')).then(s => on && setItems(s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }))), err => { console.error(err); if (on) toast('Les articles ne se chargent pas', 'error'); });
    return () => { on = false; };
  }, [sale.id, toast]);
  const refunded = sale.status === 'refunded';
  const off = Math.max(0, (sale.subtotal || 0) - (sale.total || 0));
  const label = i => KIND_LABELS[i.kind] || (i.regularPrice ? 'PROMO' : '');

  const ticket = () => ({
    type: 'pos', ticketNumber: sale.saleNumber, date: dateOf(sale), clientName: sale.clientName, desk: sale.desk || null,
    paidAmount: sale.paidAmount ?? null, dueAmount: sale.dueAmount || 0, amountReceived: sale.amountReceived ?? null, change: sale.change ?? null,
    items: items.map(i => ({ code: i.barcode || products.find(p => p.id === i.productId)?.barcode || '', name: i.name, kindLabel: label(i), variantLabel: i.variantLabel, qty: Math.abs(i.quantity), unitPrice: i.unitPrice, totalPrice: i.totalPrice })),
    subtotal: sale.subtotal, discountAmount: off, total: sale.total, paymentMethod: sale.paymentMethod,
  });
  const print = () => printTickets(saleCopies(ticket()));

  // Opens the sale again in the caisse.
  function edit() {
    const why = editBlock(sale);
    if (why) { toast(why, 'error', { label: 'Compris', run: () => {} }); return; }
    const plainItems = items.map(i => ({ ...i, ref: undefined }));
    navigate('/admin/pos', { state: { editSale: JSON.parse(JSON.stringify({
      editing: { sale, items: plainItems }, cart: toCart(plainItems, products, services),
      clientId: sale.clientId, clientName: sale.clientName, clientPhone: sale.clientPhone || '', clientICE: sale.clientICE || '', clientType: sale.clientType || 'retail',
      remiseGlobalDH: sale.discountAmount || 0,
    })) } });
  }

  // Puts the items back in stock and takes the sale off the client's total.
  async function undo(erase) {
    if (sale.invoiceNumber) { toast(`Annulez d'abord la facture ${sale.invoiceNumber}`, 'error'); return; }
    if (!window.confirm(erase ? 'Effacer cette vente ? On ne la reverra plus.' : `Rembourser ${formatPrice(sale.total)} ? Les articles retournent au stock.`)) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      if (!refunded) {
        moveStock(batch, toStockLines(items, 1), { type: 'return', refId: sale.id, ref: sale.saleNumber, note: erase ? 'Vente supprimée' : '' });
        if (sale.clientId && clients.some(c => c.id === sale.clientId)) batch.update(doc(db, 'clients', sale.clientId), { totalSpent: increment(-(sale.total || 0)), totalOrders: increment(-1) });
      }
      if (erase) { items.forEach(i => batch.delete(i.ref)); batch.delete(doc(db, 'sales', sale.id)); }
      else batch.update(doc(db, 'sales', sale.id), { status: 'refunded', dueAmount: 0, refundedAt: serverTimestamp() });
      batch.delete(doc(db, 'dayStats', saleDay(sale))); // Analyses sums that day up again
      await batch.commit();
      if (erase && sale.bagId) {
        try { await saleErased(sale.bagId, sale.total || 0); } catch (err) {
          console.error(err);
          if (err.message !== 'gone') toast('Vente effacée, mais son argent est resté sur le sac. Ouvrez le sac et annulez-le.', 'error');
          onClose(); return;
        }
      }
      toast(erase ? 'Vente effacée' : 'Vente remboursée, articles remis en stock');
      onClose();
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(false); }
  }

  const state = stateOf(sale);
  return (
    <Sheet title={numberOf(sale)} onClose={onClose} wide>
      <p className="-mt-2 text-[16px] font-bold text-[#52617A]"><bdi>{sale.clientName || 'Client comptoir'}</bdi>, {dateOf(sale).toLocaleDateString('fr-FR')} à {hour(sale)}{numberOf(sale) !== sale.saleNumber && `, ticket ${sale.saleNumber}`}{state && <b className="font-black" style={{ color: state[1] }}>, {state[0]}</b>}</p>
      {!items ? <p className="py-6 text-center text-[16px] font-bold text-[#52617A]"><Loading /></p> : (
        <ul>{items.map(i => (
          <li key={i.id} className="py-2.5 border-t border-[#E4EAF4] flex items-center gap-3">
            <Thumb src={products.find(p => p.id === i.productId)?.mainImage} className="w-11 h-11" />
            <span className="flex-1 min-w-0 text-[16px] font-extrabold leading-snug"><bdi>{[i.name, i.variantLabel].filter(Boolean).join(' ')}</bdi><span className="block text-[15px] font-bold text-[#52617A]">{[label(i), `${Math.abs(i.quantity)} à ${formatPrice(i.unitPrice)}`].filter(Boolean).join(', ')}</span></span>
            <span className="text-[17px] font-black tabular-nums whitespace-nowrap">{formatPrice(i.totalPrice)}</span>
          </li>
        ))}</ul>
      )}
      <div className="border-t border-[#E4EAF4] pt-3 tabular-nums">
        {off > 0 && <p className="flex justify-between text-[16px] font-bold text-[#52617A]"><span>Remise</span><span>-{formatPrice(off)}</span></p>}
        <p className="flex justify-between items-baseline text-[17px] font-extrabold"><span>Total</span><span className="text-[28px] font-black">{formatPrice(sale.total)}</span></p>
      </div>
      {!!sale.dueAmount && sale.clientId && !refunded && <Link to={`/admin/clients/${sale.clientId}`} className={yellow}>Encaisser sur sa fiche</Link>}
      <div className="grid grid-cols-2 gap-2.5">
        <button disabled={!items} onClick={print} className={soft}><Printer size={19} /> Ticket</button>
        {!refunded && <button disabled={!items} onClick={() => printBon(ticket(), clients.find(c => c.id === sale.clientId))} className={soft}><Printer size={19} /> Bon A4</button>}
        {sale.invoiceNumber ? <Link to="/admin/factures" className={soft}><FileText size={19} /> {sale.invoiceNumber}</Link> : isManager && !refunded && sale.total > 0 && <button onClick={() => onInvoice(sale)} className={soft}><FileText size={19} /> Facture</button>}
        {isAdmin && !refunded && !FROM[sale.source] && <button disabled={!items} onClick={edit} className={soft}><Pencil size={19} /> Modifier</button>}
        {sale.orderId && <Link to={`/admin/commandes/${sale.orderId}`} className={soft}>Voir la commande</Link>}
        {sale.bagId && <Link to={`/admin/preparations/${sale.bagId}`} className={soft}>Voir le sac</Link>}
      </div>
      {sale.edits?.length > 0 && <p className="text-[15px] font-bold text-[#52617A]">{sale.edits.map(e => <span key={`${e.at.seconds}${e.at.nanoseconds}`} className="block">Modifiée le {new Date(e.at.seconds * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} par {e.by} : {formatPrice(e.from)}, puis {formatPrice(e.to)}</span>)}</p>}
      {isAdmin && <div className="flex flex-wrap justify-between gap-2">{!refunded && <button disabled={busy || !items} onClick={() => undo(false)} className="press min-h-11 text-[16px] font-extrabold text-[#B3261E] disabled:opacity-50">Rembourser</button>}<button disabled={busy || !items} onClick={() => undo(true)} className="press min-h-11 text-[16px] font-extrabold text-[#B3261E] disabled:opacity-50">Effacer</button></div>}
    </Sheet>
  );
}

// Sales on hold: helpers see only these.
function OnHold({ drafts }) {
  const navigate = useNavigate();
  const toast = useToast();
  if (!drafts.length) return null;
  return (
    <section>
      <h2 className="mb-2.5 text-[20px] font-black">En attente à la caisse</h2>
      <ul className="bg-white rounded-[18px] overflow-hidden">{drafts.map(d => {
        const n = (d.cart || []).reduce((s, i) => s + i.qty, 0);
        const total = d.total ?? (d.cart || []).reduce((s, i) => s + signOf(i) * i.priceSell * i.qty * (1 - (i.remise || 0) / 100), 0);
        return (
          <li key={d.id} className="border-t first:border-t-0 border-[#E4EAF4] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="flex-1 min-w-[150px] text-[17px] font-extrabold leading-snug"><bdi>{d.clientName || 'Client comptoir'}</bdi><span className="block text-[15px] font-bold text-[#52617A]">{hour(d)}, {count(n)}</span></span>
            <span className="text-[19px] font-black tabular-nums">{formatPrice(total)}</span>
            <span className="flex gap-2"><button onClick={() => window.confirm('Effacer cette vente en attente ?') && deleteDoc(doc(db, 'drafts', d.id)).catch(err => { console.error(err); toast('Pas effacée. Réessayez.', 'error'); })} className="press min-h-12 px-3 text-[16px] font-extrabold text-[#B3261E]">Effacer</button><button onClick={() => navigate('/admin/pos', { state: { resumeDraft: { ...d } } })} className={`${yellow} !min-h-12 !text-[16px]`}>Reprendre</button></span>
          </li>
        );
      })}</ul>
    </section>
  );
}

export default function Sales() {
  const { isManager } = useAuth();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(() => startOf(new Date()));
  const [sales, setSales] = useState(null);
  const [failed, setFailed] = useState(false);
  const [drafts, setDrafts] = useState([]);
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState(null);
  const [exact, setExact] = useState([]);
  const [invoicing, setInvoicing] = useState(null);
  const text = flat(q).trim();
  const openId = params.get('vente');

  useEffect(() => {
    if (!isManager) return;
    return onSnapshot(query(collection(db, 'sales'), where('createdAt', '>=', Timestamp.fromDate(day)), where('createdAt', '<=', Timestamp.fromDate(new Date(addDays(day, 1) - 1))), orderBy('createdAt', 'desc')),
      s => { setSales(s.docs.map(d => ({ id: d.id, ...d.data() }))); setFailed(false); }, err => { console.error(err); setSales([]); setFailed(true); });
  }, [isManager, day]);
  useEffect(() => onSnapshot(query(collection(db, 'drafts'), orderBy('createdAt', 'desc')), s => setDrafts(s.docs.map(d => ({ id: d.id, ...d.data() }))), err => console.error(err)), []);

  // Looking for one: its exact number whatever the day, or a name in the last ones.
  const looking = text.length > 1;
  useEffect(() => {
    if (!looking || recent || !isManager) return;
    getDocs(query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(1000))).then(s => setRecent(s.docs.map(d => ({ id: d.id, ...d.data() }))), err => { console.error(err); setRecent([]); });
  }, [looking, recent, isManager]);
  useEffect(() => {
    if (!looking || !isManager || !/\d/.test(text)) return;
    const timer = setTimeout(() => getDocs(query(collection(db, 'sales'), where('saleNumber', '==', q.trim().toUpperCase()))).then(s => setExact(s.docs.map(d => ({ id: d.id, ...d.data() }))), err => console.error(err)), 300);
    return () => clearTimeout(timer);
  }, [looking, isManager, text, q]);

  const shown = useMemo(() => {
    const base = looking ? [...new Map([...exact, ...(recent || [])].map(s => [s.id, s])).values()].filter(s => flat(`${s.saleNumber} ${numberOf(s)} ${s.clientName} ${s.clientPhone || ''} ${s.invoiceNumber || ''}`).includes(text)).slice(0, 100) : sales || [];
    return base.filter(isKind[kind]);
  }, [looking, exact, recent, text, sales, kind]);
  const listed = [...shown, ...(sales || []), ...exact, ...(recent || [])].find(s => s.id === openId);
  const alone = useMyDoc('sales', isManager && openId && !listed ? openId : null);
  const open = listed || alone;
  const today = startOf(new Date());
  const loading = looking ? !recent : !sales;

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <div className="max-w-[1200px] mx-auto p-3.5 md:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3"><h1 className="flex-1 min-w-[140px] text-[28px] md:text-[32px] font-black tracking-tight">Ventes<Dot /></h1>{isManager && <label className="w-full md:w-[420px] flex items-center gap-2.5 h-[52px] px-4 rounded-[14px] bg-white"><Search size={21} className="text-[#0D47A1] shrink-0" /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Numéro du ticket ou client" aria-label="Chercher une vente" className="flex-1 min-w-0 bg-transparent outline-none text-[17px] font-bold placeholder:text-[#52617A]" /></label>}</div>
        {!looking && <OnHold drafts={drafts} />}
        {!isManager && !drafts.length && <p className="py-10 text-center text-[18px] font-extrabold">Aucune vente en attente</p>}
        {isManager && <>
          <div className="flex flex-wrap items-center gap-2.5">
            {!looking && <div className="flex items-center bg-white rounded-[14px] h-[50px]"><button aria-label="Jour précédent" onClick={() => { setSales(null); setDay(d => addDays(d, -1)); }} className="press w-12 h-12 grid place-items-center text-[#0D47A1]"><ChevronLeft size={24} strokeWidth={2.6} /></button><label className="relative text-[17px] font-black whitespace-nowrap cursor-pointer">{day.getTime() === today.getTime() ? "Aujourd'hui" : day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())}<input type="date" aria-label="Choisir un jour" max={new Date().toLocaleDateString('en-CA')} value={day.toLocaleDateString('en-CA')} onChange={e => { if (e.target.value) { setSales(null); setDay(startOf(`${e.target.value}T00:00`)); } }} onClick={e => e.target.showPicker?.()} className="absolute inset-0 opacity-0 cursor-pointer" /></label><button aria-label="Jour suivant" disabled={day >= today} onClick={() => { setSales(null); setDay(d => addDays(d, 1)); }} className="press w-12 h-12 grid place-items-center text-[#0D47A1] disabled:opacity-30"><ChevronRight size={24} strokeWidth={2.6} /></button></div>}
            <div role="group" aria-label="Filtrer" className="flex gap-2 overflow-x-auto max-w-full">{KINDS.map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)} className={`press h-[50px] px-4 shrink-0 rounded-[14px] text-[16px] font-extrabold ${kind === k ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l}</button>)}</div>
          </div>
          {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Les ventes ne se chargent pas. Rechargez la page.</p>}
          {loading ? <p className="py-10 text-center text-[16px] font-bold text-[#52617A]"><Loading /></p> : !shown.length ? !failed && <div className="py-10 flex flex-col items-center gap-3 text-center"><NotFoundDrawing /><p className="text-[18px] font-extrabold">{looking ? 'Aucune vente trouvée' : 'Aucune vente'}</p></div> : <>
            <div className="hidden md:block bg-white rounded-[18px] overflow-hidden">
              <table className="w-full text-[17px] font-bold">
                <thead><tr className="text-[15px] text-[#52617A] text-left"><th scope="col" className="py-3.5 pl-5 pr-2">Numéro</th><th scope="col" className="px-2">{looking ? 'Date' : 'Heure'}</th><th scope="col" className="px-2">Client</th><th scope="col" className="px-2">Contenu</th><th scope="col" className="px-2">Où</th><th scope="col" className="pl-2 pr-5 text-right">Total</th></tr></thead>
                <tbody>{shown.map(s => { const st = stateOf(s); return (
                  <tr key={s.id} onClick={() => setParams({ vente: s.id })} className="border-t border-[#E4EAF4] cursor-pointer hover:bg-[#F8FAFD]">
                    <th scope="row" className="py-3 pl-5 pr-2 text-left font-black whitespace-nowrap"><button className="min-h-11 font-black">{numberOf(s)}</button></th>
                    <td className="px-2 whitespace-nowrap tabular-nums">{looking ? dateOf(s).toLocaleDateString('fr-FR') : hour(s)}</td><td className="px-2 font-extrabold"><bdi>{s.clientName || 'Client comptoir'}</bdi></td><td className="px-2 whitespace-nowrap">{count(s.itemsCount ?? 0)}</td><td className="px-2">{FROM[s.source] || 'Caisse'}</td>
                    <td className="pl-2 pr-5 text-right tabular-nums whitespace-nowrap"><span className="text-[19px] font-black">{formatPrice(s.total)}</span>{st && <span className="block text-[15px] font-extrabold" style={{ color: st[1] }}>{st[0]}</span>}</td>
                  </tr>); })}</tbody>
              </table>
            </div>
            <ul className="md:hidden bg-white rounded-[18px] overflow-hidden">{shown.map(s => { const st = stateOf(s); return (
              <li key={s.id} className="border-t first:border-t-0 border-[#E4EAF4]"><button onClick={() => setParams({ vente: s.id })} className="press w-full min-h-[68px] px-4 py-2.5 flex items-center gap-3 text-left"><span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-snug"><bdi>{s.clientName || 'Client comptoir'}</bdi></span><span className="block text-[15px] font-bold text-[#52617A]">{numberOf(s)}, {looking ? dateOf(s).toLocaleDateString('fr-FR') : hour(s)}</span></span><span className="text-right tabular-nums"><span className="block text-[18px] font-black whitespace-nowrap">{formatPrice(s.total)}</span>{st && <span className="block text-[14px] font-extrabold" style={{ color: st[1] }}>{st[0]}</span>}</span></button></li>); })}</ul>
          </>}
        </>}
      </div>
      {open && !invoicing && <SaleSheet key={open.id} sale={open} onClose={() => setParams({})} onInvoice={setInvoicing} />}
      {invoicing && <InvoiceSheet sales={[invoicing]} onClose={() => setInvoicing(null)} />}
    </div>
  );
}
