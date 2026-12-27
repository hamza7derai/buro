import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { ArrowLeft, X } from 'lucide-react';
import { db } from '../firebase';
import AddArticle from '../components/purchases/AddArticle';
import { money } from '../components/purchases/ArrivalRow';
import Num from '../components/purchases/Num';
import SupplierSheet from '../components/purchases/SupplierSheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { newArrivalId } from '../hooks/useArrivals';
import { useProducts } from '../hooks/useProducts';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { useSuppliers } from '../hooks/useSuppliers';
import { bestSupplier, betterThan } from '../lib/purchases';
import { printPurchaseOrder } from '../lib/purchaseOrderPdf';
import { poStatusMeta } from '../lib/purchaseOrderStatus';
import Loading from '../components/Loading';

const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const itemOf = p => ({ productId: p.id, name: p.name, barcode: p.barcode || '', currentStock: p.totalStock ?? 0, quantityOrdered: 1, isNewProduct: false });

function OrderForm({ order }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { userData } = useAuth();
  const { products, costs } = useProducts();
  const { suppliers } = useSuppliers();
  const { generateOrderNumber, createPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, closePurchaseOrder } = usePurchaseOrders();
  const idRef = useRef(order?.id || doc(collection(db, 'purchaseOrders')).id);
  const [supplierId, setSupplierId] = useState(order?.supplierId || state?.supplierId || '');
  const [newName, setNewName] = useState('');
  const [date, setDate] = useState(() => isoDay(order?.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000) : new Date()));
  const [items, setItems] = useState(() => (order?.items || state?.items || []).map(i => ({ ...i })));
  const [notes, setNotes] = useState(order?.notes || '');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef(null);

  const supplier = suppliers.find(x => x.id === supplierId) || null;
  const status = order?.status || 'brouillon';
  const meta = poStatusMeta(status);
  const canReceive = ['envoyée', 'partielle'].includes(status);
  const setItem = (n, data) => setItems(list => list.map((x, i) => (i === n ? { ...x, ...data } : x)));

  const rows = items.map(item => {
    const product = products.find(p => p.id === item.productId);
    const own = product && costs[product.id];
    const best = product && bestSupplier(product, own, suppliers);
    return { item, product, best, better: supplier && product ? betterThan(product, own, suppliers, supplier.id) : null, cost: own?.offers?.[supplierId]?.cost || 0 };
  });
  // Without a supplier yet: who should get what.
  const groups = new Map();
  if (!order) rows.forEach(({ item, best }) => { const k = best?.supplier.id || ''; groups.set(k, { name: best?.supplier.name || '', items: [...(groups.get(k)?.items || []), item] }); });
  const known = [...groups].filter(([k]) => k);
  const estimate = supplier && rows.length > 0 && rows.every(r => r.cost > 0) ? rows.reduce((n, r) => n + r.cost * (r.item.quantityOrdered || 0), 0) : 0;

  function add({ product, qty }) {
    const n = items.findIndex(i => i.productId === product.id);
    if (n >= 0) toast('Déjà dans la commande'); else setItems(list => [...list, { ...itemOf(product), quantityOrdered: qty || 1 }]);
    const at = n >= 0 ? n : items.length;
    setTimeout(() => document.querySelectorAll('[data-qty]')[at]?.focus(), 0);
  }
  const addText = text => { const isCode = /^\d{6,}$/.test(text); setItems(list => [...list, { productId: null, name: isCode ? '' : text, barcode: isCode ? text : '', currentStock: null, quantityOrdered: 1, isNewProduct: true }]); };

  const payload = (list, sup, nextStatus, number) => ({
    orderNumber: number, supplierId: sup?.id || null, supplierName: sup?.name || '', status: nextStatus, notes: notes.trim(),
    items: list.map(it => ({ productId: it.productId || null, name: it.name.trim(), barcode: it.barcode?.trim() || '', currentStock: it.productId ? it.currentStock ?? 0 : null, quantityOrdered: Number(it.quantityOrdered) || 0, isNewProduct: !it.productId, ...(it.quantityReceived && { quantityReceived: it.quantityReceived }) })),
    createdAt: Timestamp.fromDate(new Date(`${date}T00:00:00`)), createdBy: userData?.email || userData?.displayName || '',
  });
  const problem = !items.length ? 'Ajoutez au moins un article' : items.some(i => !i.name.trim()) ? 'Écrivez le nom de chaque article' : items.some(i => !(i.quantityOrdered > 0)) ? 'Une quantité manque' : '';

  async function run(fn) {
    if (busy) return;
    if (problem) { toast(problem, 'error'); return; }
    setBusy(true);
    try { await fn(); } catch (err) { console.error(err); toast('Pas enregistré. Réessayez.', 'error'); }
    setBusy(false);
  }
  const write = data => (order ? updatePurchaseOrder(idRef.current, data) : createPurchaseOrder(idRef.current, data));
  const save = () => run(async () => { await write(payload(items, supplier, status, order?.orderNumber || generateOrderNumber())); toast('Commande enregistrée'); navigate('/admin/achats'); });
  function print() {
    if (!problem && !supplier) { toast("Choisissez le fournisseur avant d'envoyer", 'error'); return; }
    run(async () => {
      const first = status === 'brouillon';
      const data = { ...payload(items, supplier, first ? 'envoyée' : status, order?.orderNumber || generateOrderNumber()), ...(first && { sentAt: serverTimestamp() }) };
      await write(data);
      printPurchaseOrder({ ...data, id: idRef.current }, supplier);
      if (!order) navigate(`/admin/achats/${idRef.current}`, { replace: true });
    });
  }
  const split = () => run(async () => {
    const list = [...groups];
    for (let i = 0; i < list.length; i += 1) {
      const [id, g] = list[i];
      await createPurchaseOrder(doc(collection(db, 'purchaseOrders')).id, payload(g.items, suppliers.find(x => x.id === id), 'brouillon', generateOrderNumber(i)));
    }
    toast(`${list.length} commandes préparées`);
    navigate('/admin/achats');
  });
  async function close() {
    if (!window.confirm('Clôturer ce bon ? Le stock ne changera pas.')) return;
    try { await closePurchaseOrder(idRef.current); toast('Bon clôturé, stock inchangé'); } catch (err) { console.error(err); toast('Pas enregistré. Réessayez.', 'error'); }
  }
  async function remove() {
    if (!window.confirm('Supprimer cette commande ?')) return;
    try { await deletePurchaseOrder(idRef.current); navigate('/admin/achats'); } catch (err) { console.error(err); toast('Pas supprimé. Réessayez.', 'error'); }
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <header className="bg-[#0D47A1] text-white px-4 md:px-8 py-4">
          <div className="max-w-[836px] mx-auto flex flex-wrap items-center gap-2">
            <Link to="/admin/achats" aria-label="Retour aux achats" className="press w-11 h-11 -ml-2 grid place-items-center"><ArrowLeft size={24} /></Link>
            <h1 className="flex-1 min-w-[200px] text-[24px] font-black leading-tight">{order ? 'Commande' : 'Nouvelle commande'}{order && <span className="block text-[15px] font-bold text-[#DCE8FA]">{order.orderNumber} · {meta.label}</span>}</h1>
            {canReceive && <button onClick={() => navigate(`/admin/achats/arrivage/${newArrivalId()}`, { state: { isNew: true, orderId: order.id } })} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black">Recevoir la commande</button>}
          </div>
        </header>
        <main className="max-w-[900px] mx-auto px-3.5 md:px-8 py-5 flex flex-col gap-4">
          <section className="grid sm:grid-cols-[2fr_1fr] gap-3">
            <label className={labelCls}>Fournisseur
              <select aria-label="Fournisseur" value={supplierId} onChange={e => (e.target.value === '+' ? setAdding(true) : setSupplierId(e.target.value))} className={fieldCls}>
                <option value="">Choisir</option>
                {newName && !supplier && supplierId && <option value={supplierId}>{newName}</option>}
                {suppliers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                <option value="+">+ Nouveau fournisseur</option>
              </select>
            </label>
            <label className={labelCls}>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} className={fieldCls} /></label>
          </section>
          {!supplierId && known.length > 0 && (
            <section className="bg-[#DCE8FA] rounded-2xl p-4 flex flex-col gap-3">
              <h2 className="text-[17px] font-black">Au meilleur prix</h2>
              <ul className="text-[16px] font-bold">{[...groups].map(([k, g]) => <li key={k} className="flex justify-between gap-3 py-0.5"><bdi>{g.name || 'Pas encore de fournisseur connu'}</bdi><span className="shrink-0">{g.items.length} article{g.items.length > 1 ? 's' : ''}</span></li>)}</ul>
              {groups.size > 1 ? <button disabled={busy} onClick={split} className="press self-start min-h-12 px-5 rounded-xl bg-[#0D47A1] text-white text-[16px] font-extrabold">Faire une commande par fournisseur</button>
                : <button onClick={() => setSupplierId(known[0][0])} className="press self-start min-h-12 px-5 rounded-xl bg-[#0D47A1] text-white text-[16px] font-extrabold">Commander chez <bdi>{known[0][1].name}</bdi></button>}
            </section>
          )}
          <div className="sticky top-2 z-20"><AddArticle supplierId={supplierId} onAdd={add} onNew={addText} inputRef={searchRef} /></div>
          {rows.length > 0 && (
            <section className="bg-white rounded-2xl divide-y divide-[#E4EAF4] overflow-hidden">
              {rows.map(({ item, product, better, best, cost }, n) => (
                <div key={item.productId || n} className="px-4 md:px-5 py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    {item.productId ? <div className="text-[17px] font-extrabold leading-tight"><bdi>{item.name}</bdi></div>
                      : <input dir="auto" value={item.name} onChange={e => setItem(n, { name: e.target.value })} placeholder="Nom de l'article" aria-label="Nom de l'article" className={`${fieldCls} !h-11 !text-[17px]`} />}
                    <div className="text-[15px] font-bold text-[#52617A]">{[product ? `stock ${product.totalStock ?? 0}` : item.barcode, cost > 0 && `${money(cost)} DH`, item.quantityReceived > 0 && `reçu ${item.quantityReceived}`].filter(Boolean).join(' · ')}</div>
                    {(better || (!supplierId && best)) && (() => { const b = better || best; return <div className={`text-[15px] font-extrabold ${better ? 'text-[#A33B00]' : 'text-[#0D47A1]'}`}>{b.cost > 0 ? <>{better ? 'Moins cher' : 'Le moins cher'} chez <bdi>{b.supplier.name}</bdi> : {money(b.cost)}</> : <>C'est un article de <bdi>{b.supplier.name}</bdi></>}</div>; })()}
                  </div>
                  <Num data-qty whole label={`Quantité, ${item.name}`} value={item.quantityOrdered} onChange={quantityOrdered => setItem(n, { quantityOrdered })} onKeyDown={e => e.key === 'Enter' && searchRef.current?.focus()} className="!w-[82px] !h-12 !text-center !text-[20px] !font-black shrink-0" />
                  <button onClick={() => setItems(list => list.filter((_, i) => i !== n))} aria-label={`Retirer ${item.name}`} className="press w-11 h-11 shrink-0 rounded-xl text-[#52617A] grid place-items-center"><X size={20} /></button>
                </div>
              ))}
            </section>
          )}
          <label className={labelCls}>Note pour le fournisseur<textarea dir="auto" rows={2} value={notes} onChange={e => setNotes(e.target.value)} className={`${fieldCls} !h-auto py-3`} /></label>
          <div className="flex flex-wrap gap-x-5">
            {canReceive && <button onClick={close} className="press min-h-11 text-[16px] font-extrabold underline">Clôturer sans stock</button>}
            {order && !order.items?.some(i => i.quantityReceived > 0) && <button onClick={remove} className="press min-h-11 text-[16px] font-extrabold text-[#B3261E] underline">Supprimer la commande</button>}
          </div>
        </main>
      </div>
      <footer className="shrink-0 bg-white border-t border-[#C9D5E8] px-4 md:px-8 py-3">
        <div className="max-w-[836px] mx-auto flex flex-wrap items-center gap-2.5">
          <div className="basis-full sm:basis-auto sm:flex-1 text-[17px] font-extrabold">{items.length} article{items.length > 1 ? 's' : ''}{estimate > 0 && `, environ ${money(estimate)} DH`}</div>
          <button disabled={busy} onClick={save} className="press flex-1 sm:flex-none h-14 px-5 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold disabled:opacity-50">Enregistrer</button>
          <button disabled={busy} onClick={print} className="press flex-1 sm:flex-none h-14 px-7 rounded-2xl bg-[#FFC107] text-[17px] font-black disabled:opacity-50">Imprimer</button>
        </div>
      </footer>
      {adding && <SupplierSheet onClose={() => setAdding(false)} onSaved={x => { setSupplierId(x.id); setNewName(x.name); }} />}
    </div>
  );
}

export default function PurchaseOrderForm() {
  const { id } = useParams();
  const { orders, loading } = usePurchaseOrders();
  const order = id ? orders.find(o => o.id === id) : null;
  const navigate = useNavigate();
  const missing = !!id && !loading && !order;
  useEffect(() => { if (missing) navigate('/admin/achats', { replace: true }); }, [missing]);
  if (loading || missing) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[17px] font-bold text-[#52617A]"><Loading /></div>;
  return <OrderForm key={id || 'new'} order={order} />;
}
