import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import { DoneDrawing } from '../components/Drawings';
import Thumb from '../components/Thumb';
import { useBags } from '../hooks/useBags';
import { useDay, useSaleItems } from '../hooks/useDay';
import { useOpenBons } from '../hooks/useAccounts';
import { useProducts } from '../hooks/useProducts';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import { sumDue } from '../lib/accounts';
import { groupOf, planBags } from '../lib/bags';
import { addDays, bestOf, between, cashOf, profitOf, soldOf } from '../lib/day';
import { isHome } from '../lib/orders';
import { formatPrice } from '../lib/pricing';
import { isUnpriced } from '../lib/productSmart';
import { currentSchoolYear } from '../lib/schoolLists';
import { stockLevel } from '../lib/stock';
import Dot from '../components/Dot';
import Loading from '../components/Loading';

const s = n => (n > 1 ? 's' : '');
const card = 'bg-white rounded-[18px]';
const H2 = ({ children }) => <h2 className="mb-2.5 text-[21px] font-black tracking-tight">{children}</h2>;
const Wait = () => <span className="opacity-60">...</span>;

// The last 7 days. A tap on a bar shows that day.
function Sold({ day }) {
  const { getCost } = useProducts();
  const { today, week, live, loading } = day;
  const [back, setBack] = useState(0); // days before today
  const [open, setOpen] = useState(false);
  const days = useMemo(() => {
    const all = [...(week || []), ...(live.sales || [])];
    return [6, 5, 4, 3, 2, 1, 0].map(n => { const date = addDays(today, -n); const sales = between(all, date.getTime(), addDays(date, 1).getTime()); return { n, date, sales, sold: soldOf(sales) }; });
  }, [week, live.sales, today]);
  const shown = days.find(d => d.n === back);
  const { ready, failed, items } = useSaleItems(shown.sales, open);
  const top = Math.max(1, ...days.map(d => d.sold));
  const before = addDays(today, -7);
  const [now] = useState(() => Date.now());
  const sameTime = soldOf(between(week || [], before.getTime(), before.getTime() + (now - today.getTime())));
  const { profit, unknown } = ready ? profitOf(shown.sales, items, i => getCost({ id: i.productId || i.serviceId }, i.variantId ? { id: i.variantId } : null)) : {};
  const name = date => date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section aria-label="Ventes" className="bg-[#0D47A1] text-white px-[18px] pt-4 pb-5 lg:rounded-[22px] lg:px-7 lg:py-6 flex flex-col lg:flex-row lg:items-end gap-x-12 gap-y-5">
      <div className="flex-1 min-w-0">
        <p className="text-[17px] font-extrabold">{back ? `Vendu ${name(shown.date)}` : "Vendu aujourd'hui"}</p>
        <p aria-live="polite" className="text-[46px] lg:text-[60px] font-black leading-[1.1] tracking-tighter tabular-nums whitespace-nowrap">{loading ? <Wait /> : formatPrice(shown.sold)}</p>
        <p className="mt-0.5 min-h-6 text-[16px] font-bold text-[#DCE8FA]">{loading ? '' : back ? `${shown.sales.length} vente${s(shown.sales.length)}` : `${today.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase())} dernier, à la même heure : ${formatPrice(sameTime)}`}</p>
        <button onClick={() => setOpen(v => !v)} aria-pressed={open} className="press mt-3 min-h-12 px-4 rounded-[13px] bg-[#2A5DB0] inline-flex items-center gap-2.5 text-[17px] font-extrabold tabular-nums">{open ? <EyeOff size={22} /> : <Eye size={22} />} Bénéfice <b className="font-black">{!open ? 'Voir' : failed ? 'Pas chargé' : ready ? formatPrice(profit) : <Wait />}</b></button>
        {open && unknown > 0 && <p className="mt-2 text-[15px] font-bold text-[#DCE8FA]">{unknown} article{s(unknown)} vendu{s(unknown)} sans prix d'achat, pas compté{s(unknown)} dans le bénéfice.</p>}
      </div>
      <div role="group" aria-label="Les 7 derniers jours" className="lg:w-[46%] grid grid-cols-7 gap-1.5">
        {days.map(d => {
          const on = d.n === back;
          return (
            <button key={d.n} onClick={() => setBack(d.n)} aria-pressed={on} aria-label={`${name(d.date)} : ${formatPrice(d.sold)}`} title={`${name(d.date)} : ${formatPrice(d.sold)}`} className={`group h-[134px] flex flex-col justify-end items-center gap-1.5 text-[15px] ${on ? 'font-black' : 'font-bold text-[#DCE8FA]'}`}>
              <span className={`w-6 rounded-t-[4px] transition-[height] ${on ? 'bg-[#FFC107]' : 'bg-[#7FA6DE] group-hover:bg-[#A9C4EA]'}`} style={{ height: Math.max(3, Math.round(d.sold / top * 98)) }} />
              {d.date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '').replace(/^./, c => c.toUpperCase())}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ToDo({ bags, drafts }) {
  const { orders, confirmed } = useOrderNotifications();
  const { products, variantBarcodeIndex, loading } = useProducts();
  const { orders: bought } = usePurchaseOrders();
  const { waiting, needs } = useMemo(() => planBags(bags, products, confirmed, variantBarcodeIndex), [bags, products, confirmed, variantBarcodeIndex]);
  const stuck = new Set(needs.flatMap(n => n.bags.filter(b => !b.ok).map(b => b.id))); // still wait for something
  const coming = new Map();
  bought.filter(o => ['envoyée', 'partielle'].includes(o.status)).forEach(o => (o.items || []).forEach(i => coming.set(i.productId, (coming.get(i.productId) || 0) + Math.max(0, (i.quantityOrdered || 0) - (i.quantityReceived || 0)))));
  const step = k => orders.filter(o => o.step === k);
  const level = k => products.filter(p => stockLevel(p).key === k).length;
  const rows = [
    ['Client', 'à appeler', step('call').length, 'Commandes du site', '/admin/commandes', { step: 'call' }, true],
    ['Commande', 'à préparer', step('pack').length, '', '/admin/commandes', { step: 'pack' }, true],
    ['Commande', 'à livrer', step('ready').filter(isHome).length, '', '/admin/commandes/livraisons', null, true],
    ['Commande', 'à remettre au magasin', step('ready').filter(o => !isHome(o)).length, '', '/admin/commandes', { step: 'ready' }, false],
    ['Livre', 'à commander', needs.filter(n => n.book && n.short > (coming.get(n.product?.id) || 0)).length, 'Des clients attendent', '/admin/preparations', { tab: 'order' }, true],
    ['Sac', 'à compléter', bags.filter(b => groupOf(b, waiting) === 'short' && !stuck.has(b.id)).length, 'Tout est arrivé', '/admin/preparations', { group: 'short' }, true],
    ['Sac', 'prêt@ à prendre', bags.filter(b => groupOf(b, waiting) === 'ready').length, 'Prévenir les parents', '/admin/preparations', { group: 'ready' }, false],
    ['Vente', 'en attente à la caisse', drafts.length, '', '/admin/ventes', null, false],
    ['Produit', 'presque fini@', level('low'), '', '/admin/stock', { filter: 'low' }, false],
    ['Produit', 'épuisé@', level('out'), '', '/admin/stock', { filter: 'out' }, false],
    ['Produit', 'à vérifier', level('error'), 'Le stock est sous zéro', '/admin/stock', { filter: 'error' }, false],
    ['Produit', 'sans prix', products.filter(p => isUnpriced(p, variantBarcodeIndex.filter(v => v.productId === p.id))).length, 'Pas vendus sur le site', '/admin/produits', { view: 'price' }, false],
  ].filter(r => r[2] > 0);
  if (loading) return <p className={`${card} py-10 text-center text-[16px] font-bold text-[#52617A]`}><Loading /></p>;
  if (!rows.length) return <div className={`${card} py-8 flex flex-col items-center gap-3`}><DoneDrawing /><p className="text-[18px] font-extrabold">Tout est fait</p></div>;
  return (
    <ul className={`${card} overflow-hidden`}>{rows.map(([what, state, n, note, to, ask, hot]) => (
      <li key={what + state} className="border-t first:border-t-0 border-[#E4EAF4]">
        <Link to={to} state={ask} className="press min-h-[62px] pl-4 pr-3 py-2 flex items-center gap-3.5">
          <span className={`shrink-0 min-w-[46px] h-[42px] px-2 rounded-[11px] grid place-items-center text-[21px] font-black tabular-nums ${hot ? 'bg-[#FFC107]' : 'bg-[#EAF0FA]'}`}>{n}</span>
          <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-tight">{what}{s(n)} {state.replace('@', s(n))}{note && <span className="block text-[15px] font-bold text-[#52617A]">{note}</span>}</span>
          <ChevronRight size={21} className="text-[#8A9BB5] shrink-0" />
        </Link>
      </li>
    ))}</ul>
  );
}

function Cash({ day, bags }) {
  const { live, today } = day;
  const ready = live.sales && live.payments && live.refunded && live.out;
  if (!ready) return <p className={`${card} py-10 text-center text-[16px] font-bold text-[#52617A]`}>{day.failed ? 'Pas chargé. Rechargez la page.' : <Loading />}</p>;
  const m = cashOf({ sales: live.sales, payments: live.payments, bags, refunded: live.refunded, out: live.out.reduce((t, o) => t + (o.cashOut || 0), 0), from: today.getTime() });
  const credit = live.sales.filter(x => x.status !== 'refunded' && x.dueAmount > 0).reduce((t, x) => t + x.dueAmount, 0);
  const rows = [['Caisse', m.caisse], ['Sacs', m.bags], ['Commandes du site', m.site], ['Anciens bons payés', m.accounts], ['Remboursé', -m.refunds]].filter(([, v]) => v);
  return (
    <div className={`${card} px-[18px] py-4 tabular-nums`}>
      <p className="text-[34px] font-black leading-tight tracking-tight">{formatPrice(m.total)}</p>
      {rows.length > 1 && <ul className="mt-2">{rows.map(([a, v]) => <li key={a} className="py-2.5 border-t border-[#E4EAF4] flex justify-between gap-3 text-[17px] font-bold"><span>{a}</span><b className="font-black whitespace-nowrap">{formatPrice(v)}</b></li>)}</ul>}
      {m.out > 0 && <Link to="/admin/commandes/livraisons" className="press mt-2 min-h-12 px-3.5 py-2 rounded-xl bg-[#FFF6DA] flex items-center justify-between gap-3 text-[16px] font-extrabold"><span>Encore avec le livreur</span><b className="font-black whitespace-nowrap">{formatPrice(m.out)}</b></Link>}
      {credit > 0 && <p className="mt-3 text-[15px] font-bold text-[#52617A] leading-snug">{formatPrice(credit)} vendus sur le compte aujourd'hui, pas encore payés.</p>}
    </div>
  );
}

function Owed() {
  const { bons, loading, failed } = useOpenBons();
  const people = new Set(bons.filter(b => b.dueAmount > 0).map(b => b.clientId)).size;
  return (
    <Link to="/admin/clients" className={`press ${card} pl-[18px] pr-3.5 py-4 flex items-center gap-3`}>
      <span className="flex-1 min-w-0"><span className="block text-[16px] font-extrabold">On vous doit</span><span className="block text-[30px] font-black leading-tight tracking-tight tabular-nums">{loading ? <Wait /> : failed ? 'Pas chargé' : formatPrice(sumDue(bons))}</span>{!loading && <span className="text-[15px] font-bold text-[#52617A]">{people} client{s(people)}</span>}</span>
      <ChevronRight size={23} className="text-[#8A9BB5] shrink-0" />
    </Link>
  );
}

function Best({ moves }) {
  const { products } = useProducts();
  const best = bestOf(moves || []);
  if (!best.length) return <p className={`${card} py-10 text-center text-[17px] font-extrabold`}>{moves ? 'Rien de vendu pour le moment' : <Loading />}</p>;
  return (
    <ul className={`${card} overflow-hidden`}>{best.map(b => {
      const p = products.find(x => x.id === b.productId);
      const level = p && stockLevel(p);
      return (
        <li key={b.productId} className="border-t first:border-t-0 border-[#E4EAF4] pl-3 pr-4 py-2.5 flex items-center gap-3">
          <Thumb src={p?.mainImage} className="w-12 h-12" />
          <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-tight"><bdi>{p?.name || b.name}</bdi>{p && <span className="block text-[15px] font-bold" style={{ color: ['low', 'out', 'error'].includes(level.key) ? level.color : '#52617A' }}>{level.key === 'unknown' ? 'Stock à compter' : `Il en reste ${p.totalStock ?? 0}`}</span>}</span>
          <span className="text-right shrink-0"><b className="block text-[21px] font-black leading-tight tabular-nums">{b.qty}</b><span className="text-[14px] font-bold text-[#52617A]">vendu{s(b.qty)}</span></span>
        </li>
      );
    })}</ul>
  );
}

// The day at a glance: what sold, what to do, the money in the drawer.
export default function Dashboard() {
  const [season] = useState(currentSchoolYear);
  const { bags } = useBags(season);
  const day = useDay();
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <div className="max-w-[1320px] mx-auto lg:p-6 flex flex-col lg:gap-5">
        <h1 className="bg-[#0D47A1] text-white lg:bg-transparent lg:text-[#14213D] px-[18px] lg:px-0 pt-5 lg:pt-0 text-[27px] lg:text-[32px] font-black tracking-tight leading-none">Tableau de bord<Dot /></h1>
        {day.failed && <p role="alert" className="px-[18px] lg:px-0 py-3 text-[16px] font-extrabold text-[#B3261E]">Certains chiffres ne se chargent pas. Rechargez la page.</p>}
        <Sold day={day} />
        <div className="px-3.5 lg:px-0 py-5 lg:py-1 grid lg:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
          <section><H2>À faire</H2><ToDo bags={bags} drafts={day.live.drafts || []} /></section>
          <section className="flex flex-col gap-4"><div><H2>Argent reçu aujourd'hui</H2><Cash day={day} bags={bags} /></div><Owed /></section>
          <section><H2>Les plus vendus aujourd'hui</H2><Best moves={day.live.moves} /></section>
        </div>
      </div>
    </div>
  );
}
