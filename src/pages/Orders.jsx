import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { Printer, Search, Truck } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import DeliveryPrices from '../components/DeliveryPrices';
import { NotFoundDrawing } from '../components/Drawings';
import OrderDetail from '../components/orders/OrderDetail';
import { printGather } from '../components/orders/printOrder';
import { OrderCard, soft, STEPS } from '../components/orders/ui';
import { useOrder } from '../hooks/useOrder';
import { useProducts } from '../hooks/useProducts';
import { flat } from '../lib/codes';
import { isActive, isHome, linesOf, orderCode } from '../lib/orders';
import Dot from '../components/Dot';
import Loading from '../components/Loading';

const NOTHING = { call: 'Personne à appeler', pack: 'Rien à préparer', ready: 'Aucune commande prête', wait: "Aucune commande n'attend" };
const wide = () => window.matchMedia('(min-width: 1024px)').matches;

// The last finished orders, read only when someone looks for one.
function useFinished(on) {
  const { products } = useProducts();
  const [docs, setDocs] = useState(null);
  useEffect(() => {
    if (!on || docs) return;
    getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(300))).then(s => setDocs(s.docs.map(d => ({ id: d.id, ...d.data() })).filter(o => !isActive(o))), err => { console.error(err); setDocs([]); });
  }, [on, docs]);
  return useMemo(() => docs?.map(o => ({ ...o, lines: linesOf(o, products), lacks: [], step: 'done' })) || null, [docs, products]);
}

function found(order, text) {
  const digits = text.replace(/\D/g, '');
  return flat(`${orderCode(order)} ${order.orderNumber} ${order.clientName}`).includes(text) || (digits.length >= 4 && (order.clientPhone || '').includes(digits)) || (/^w?\d+$/.test(text) && Number(digits) === order.number);
}

export default function Orders() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { orders, loading, failed } = useOrderNotifications();
  const { products } = useProducts();
  const { order: asked, loading: reading } = useOrder(id);
  const [picked, setPicked] = useState(useLocation().state?.step || null); // asked by the dashboard
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [old, setOld] = useState(false);
  const [pricing, setPricing] = useState(false);
  const text = flat(q).trim();
  const finished = useFinished(old || text.length > 1);

  // Opens on the first step that has something to do.
  const step = picked || (asked && asked.step !== 'done' && asked.step) || STEPS.find(([k]) => orders.some(o => o.step === k))?.[0] || 'call';
  const mine = orders.filter(o => o.step === step);
  const shown = text ? [...orders, ...(finished || [])].filter(o => found(o, text)) : old ? finished || [] : mine;
  const current = id ? asked : null;
  const firstId = shown[0]?.id;
  useEffect(() => { if (!id && firstId && wide()) navigate(`/admin/commandes/${firstId}`, { replace: true }); }, [id, firstId, navigate]); // a computer always shows one
  const trips = orders.filter(o => o.step === 'ready' && isHome(o)).length;

  const steps = light => (
    <div role="group" aria-label="Étapes" className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      {STEPS.map(([k, label]) => {
        const on = !text && !old && k === step;
        return <Link key={k} to="/admin/commandes" role="button" aria-pressed={on} onClick={() => { setPicked(k); setOld(false); setQ(''); }} className={`press min-h-14 px-3.5 rounded-[14px] flex items-center justify-between gap-2 text-[17px] font-extrabold ${on ? (light ? 'bg-[#0D47A1] text-white' : 'bg-white text-[#0D47A1]') : light ? 'bg-white' : 'bg-[#2A5DB0] text-white'}`}><span>{label}</span><span className="text-[23px] font-black tabular-nums">{orders.filter(o => o.step === k).length}</span></Link>;
      })}
    </div>
  );
  const search = <label className="flex items-center gap-2.5 h-[52px] px-4 rounded-[14px] bg-white text-[#14213D]"><Search size={21} className="text-[#0D47A1] shrink-0" /><input value={q} onChange={e => setQ(e.target.value)} type="search" placeholder="Nom, téléphone ou numéro" aria-label="Chercher une commande" className="flex-1 min-w-0 bg-transparent outline-none text-[17px] font-bold placeholder:text-[#52617A]" /></label>;

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className={`${id ? 'hidden lg:flex' : 'flex'} shrink-0 flex-col gap-3.5 bg-[#0D47A1] text-white lg:bg-transparent lg:text-[#14213D] px-3.5 lg:px-6 pt-4 lg:pt-6 pb-4 lg:pb-0`}>
        <div className="flex items-center gap-2 lg:gap-3">
          <h1 className="flex-1 text-[25px] lg:text-[32px] font-black tracking-tight leading-none">Commandes<Dot /></h1>
          <div className="hidden lg:block w-[340px]">{search}</div>
          {isAdmin && <button onClick={() => setPricing(true)} className={`${soft} hidden lg:flex !min-h-[52px]`}>Prix de livraison</button>}
          <Link to="/admin/commandes/livraisons" className="press h-11 lg:h-[52px] px-3.5 lg:px-5 rounded-[14px] bg-[#2A5DB0] lg:bg-[#0D47A1] text-white text-[16px] font-extrabold whitespace-nowrap flex items-center gap-2"><Truck size={21} className="hidden min-[360px]:block shrink-0" /> Livraisons{trips > 0 && ` ${trips}`}</Link>
          <button aria-label="Chercher" aria-expanded={searching} onClick={() => { setSearching(v => !v); setQ(''); }} className="lg:hidden press w-11 h-11 grid place-items-center"><Search size={25} /></button>
        </div>
        {searching && <div className="lg:hidden">{search}</div>}
        <div className="lg:hidden">{steps(false)}</div>
        <div className="hidden lg:block">{steps(true)}</div>
      </header>

      <div className="flex-1 min-h-0 flex lg:gap-[18px] lg:p-6 lg:pt-[18px]">
        <div className={`${id ? 'hidden lg:flex' : 'flex'} w-full lg:w-[42%] lg:max-w-[460px] flex-col gap-2.5 overflow-y-auto p-3.5 lg:p-0`}>
          {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Les commandes ne se chargent pas. Rechargez la page.</p>}
          {(loading || ((old || text) && !finished)) && <p className="py-6 text-center text-[16px] font-bold text-[#52617A]"><Loading /></p>}
          {!text && !old && step === 'pack' && mine.length > 1 && <button onClick={() => printGather(mine, products)} className={`${soft} shrink-0`}><Printer size={19} /> Les {mine.length} papiers pour préparer</button>}
          {shown.map(o => <OrderCard key={o.id} order={o} open={o.id === current?.id} />)}
          {!loading && !shown.length && !failed && (!(old || text) || finished) && <div className="py-10 flex flex-col items-center gap-3 text-center"><NotFoundDrawing /><p className="text-[18px] font-extrabold">{text ? 'Aucune commande trouvée' : old ? 'Aucune commande terminée' : NOTHING[step]}</p></div>}
          {!text && <button onClick={() => setOld(v => !v)} className="press shrink-0 min-h-12 text-[16px] font-extrabold text-[#0D47A1]">{old ? 'Revenir aux commandes en cours' : 'Voir les commandes terminées'}</button>}
          {isAdmin && !text && <button onClick={() => setPricing(true)} className="lg:hidden press shrink-0 min-h-12 text-[16px] font-extrabold text-[#0D47A1]">Prix de livraison</button>}
        </div>
        <div className={`${id ? 'block' : 'hidden lg:block'} flex-1 min-w-0 min-h-0`}>
          {current ? <OrderDetail key={current.id} order={current} /> : id && !reading && <div className="p-10 flex flex-col items-center gap-4 text-center"><p className="text-[19px] font-extrabold">Cette commande n'existe plus</p><Link to="/admin/commandes" className="min-h-11 text-[17px] font-extrabold text-[#0D47A1] underline">Toutes les commandes</Link></div>}
        </div>
      </div>
      {pricing && <DeliveryPrices onClose={() => setPricing(false)} />}
    </div>
  );
}
