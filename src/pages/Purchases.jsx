import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { money } from '../components/purchases/ArrivalRow';
import SupplierSheet from '../components/purchases/SupplierSheet';
import { NotFoundDrawing } from '../components/Drawings';
import { newArrivalId, useArrivals } from '../hooks/useArrivals';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { useSuppliers } from '../hooks/useSuppliers';
import { schoolYearStart, totalsOf } from '../lib/purchases';
import { poStatusMeta } from '../lib/purchaseOrderStatus';
import Dot from '../components/Dot';

const day = d => (d ? d.split('-').reverse().join('/') : '');
const date = ts => (ts?.seconds ? new Date(ts.seconds * 1000).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const s = n => (n > 1 ? 's' : '');
const OPEN = ['brouillon', 'envoyée', 'partielle'];
const card = 'bg-white rounded-2xl divide-y divide-[#E4EAF4] overflow-hidden';
const row = 'press w-full min-h-[68px] px-4 md:px-5 py-2.5 flex items-center gap-3 text-left';

export function ArrivalLine({ arrival: a, withSupplier = true }) {
  const { total, units } = totalsOf(a.lines || []);
  const back = a.kind === 'return';
  const note = a.status === 'cancelled' ? ['Annulé', '#B3261E'] : a.status === 'draft' ? ['À terminer', '#A33B00'] : a.claim === 'open' ? [`${a.missingUnits} à réclamer`, '#B3261E'] : back ? ['Retour', '#0D47A1'] : null;
  return (
    <Link to={`/admin/achats/arrivage/${a.id}`} className={row}>
      <span className="flex-1 min-w-0">
        <span className="block text-[17px] font-extrabold leading-tight"><bdi>{withSupplier ? a.supplierName || 'Fournisseur à choisir' : [back ? 'Retour' : 'Bon', a.number].filter(Boolean).join(' ')}</bdi></span>
        <span className="block text-[15px] font-bold text-[#52617A]">{[day(a.date), withSupplier && a.number && `bon ${a.number}`, `${units} pièce${s(units)}`, a.invoiceNumber && `facture ${a.invoiceNumber}`].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="text-right shrink-0"><span className={`block text-[18px] font-black tabular-nums ${a.status === 'cancelled' ? 'line-through text-[#52617A]' : ''}`}>{back ? '−' : ''}{money(total)}</span>{note && <span className="block text-[14px] font-extrabold" style={{ color: note[1] }}>{note[0]}</span>}</span>
    </Link>
  );
}

const Title = ({ children, action }) => <div className="flex items-center gap-3 mb-2.5"><h2 className="flex-1 text-[21px] font-black">{children}</h2>{action}</div>;

export default function Purchases() {
  const { arrivals, loading, failed } = useArrivals();
  const { orders } = usePurchaseOrders();
  const { suppliers } = useSuppliers();
  const navigate = useNavigate();
  const [count, setCount] = useState(12);
  const [allOrders, setAllOrders] = useState(false);
  const [adding, setAdding] = useState(false);

  const open = state => navigate(`/admin/achats/arrivage/${newArrivalId()}`, { state: { isNew: true, ...state } });
  const drafts = arrivals.filter(a => a.status === 'draft');
  const claims = arrivals.filter(a => a.claim === 'open');
  const past = arrivals.filter(a => a.status !== 'draft' && a.claim !== 'open');
  const shownOrders = orders.filter(o => allOrders || OPEN.includes(o.status));
  const oldOrders = orders.length - orders.filter(o => OPEN.includes(o.status)).length;
  const from = schoolYearStart();
  const season = new Map();
  arrivals.filter(a => a.status === 'done' && new Date(a.date) >= from).forEach(a => {
    const x = season.get(a.supplierId) || { n: 0, total: 0 };
    x.n += a.kind === 'return' ? 0 : 1;
    x.total += (a.kind === 'return' ? -1 : 1) * a.total;
    season.set(a.supplierId, x);
  });
  const list = [...suppliers].sort((a, b) => (season.get(b.id)?.total || 0) - (season.get(a.id)?.total || 0) || a.name.localeCompare(b.name));

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-4 md:px-8 py-4 flex flex-wrap items-center gap-2.5">
        <h1 className="flex-1 min-w-[120px] text-[28px] font-black">Achats<Dot /></h1>
        <button onClick={() => navigate('/admin/achats/nouveau')} className="press h-12 px-4 flex-1 sm:flex-none rounded-xl bg-white/15 text-[16px] font-extrabold whitespace-nowrap">Commander</button>
        <button onClick={() => open()} className="press h-12 px-5 flex-1 sm:flex-none rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black whitespace-nowrap">Nouvel arrivage</button>
      </header>
      <main className="max-w-[1000px] mx-auto px-3.5 md:px-8 py-5 flex flex-col gap-7">
        {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Les arrivages ne se chargent pas. Rechargez la page.</p>}
        {drafts.length > 0 && <section><Title>À terminer</Title><div className={card}>{drafts.map(a => <ArrivalLine key={a.id} arrival={a} />)}</div></section>}
        {claims.length > 0 && <section><Title>À réclamer</Title><div className={card}>{claims.map(a => <ArrivalLine key={a.id} arrival={a} />)}</div></section>}
        {(shownOrders.length > 0 || oldOrders > 0) && (
          <section>
            <Title action={oldOrders > 0 && <button onClick={() => setAllOrders(v => !v)} className="press min-h-11 px-2 text-[16px] font-extrabold text-[#0D47A1]">{allOrders ? 'Cacher les anciennes' : 'Voir les anciennes'}</button>}>Commandes</Title>
            <div className={card}>
              {shownOrders.map(o => (
                <div key={o.id} className="flex items-center pr-3">
                  <Link to={`/admin/achats/${o.id}`} className={`${row} flex-1 min-w-0`}>
                    <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{o.supplierName || 'Sans fournisseur'}</bdi></span><span className="block text-[15px] font-bold text-[#52617A]">{date(o.createdAt)} · {o.items?.length || 0} article{s(o.items?.length)} · {poStatusMeta(o.status).label}</span></span>
                  </Link>
                  {['envoyée', 'partielle'].includes(o.status) && <button onClick={() => open({ orderId: o.id })} className="press h-12 px-4 shrink-0 rounded-xl bg-[#E3EBF7] text-[#0D47A1] text-[16px] font-black">Recevoir</button>}
                </div>
              ))}
              {!shownOrders.length && <p className="p-5 text-[16px] font-bold text-[#52617A]">Aucune commande en route</p>}
            </div>
          </section>
        )}
        <section>
          <Title action={<button onClick={() => setAdding(true)} className="press h-11 px-4 rounded-xl bg-[#E3EBF7] text-[#0D47A1] text-[16px] font-extrabold flex items-center gap-1.5"><Plus size={19} /> Ajouter</button>}>Fournisseurs</Title>
          {list.length > 0 ? <div className={card}>{list.map(x => {
            const y = season.get(x.id);
            return (
              <Link key={x.id} to={`/admin/achats/fournisseurs/${x.id}`} className={row}>
                <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{x.name}</bdi></span>{(y || x.owns?.length > 0) && <span className="block text-[15px] font-bold text-[#52617A]"><bdi>{[y && `${y.n} bon${s(y.n)} depuis mars`, x.owns?.length > 0 && `Ses livres : ${x.owns.join(', ')}`].filter(Boolean).join(' · ')}</bdi></span>}</span>
                {y && <span className="text-[18px] font-black tabular-nums">{money(y.total)}</span>}
                <ChevronRight size={20} className="shrink-0 text-[#52617A]" />
              </Link>
            );
          })}</div> : <p className="text-[16px] font-bold text-[#52617A]">Ajoutez vos fournisseurs, avec leurs propres éditions.</p>}
        </section>
        <section>
          <Title action={<button onClick={() => open({ kind: 'return' })} className="press min-h-11 px-4 rounded-xl border-2 border-[#0D47A1] text-[#0D47A1] text-[16px] font-extrabold">Retour au fournisseur</button>}>Derniers arrivages</Title>
          {past.length > 0 && <div className={card}>{past.slice(0, count).map(a => <ArrivalLine key={a.id} arrival={a} />)}</div>}
          {past.length > count && <button onClick={() => setCount(c => c + 30)} className="press mt-2 min-h-11 px-2 text-[16px] font-extrabold text-[#0D47A1]">Voir plus</button>}
          {!loading && !past.length && <div className="py-8 flex flex-col items-center gap-3 text-center"><NotFoundDrawing /><p className="text-[17px] font-extrabold">Aucun arrivage pour l'instant</p></div>}
        </section>
      </main>
      {adding && <SupplierSheet onClose={() => setAdding(false)} onSaved={x => navigate(`/admin/achats/fournisseurs/${x.id}`)} />}
    </div>
  );
}
