import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, MessageCircle, Pencil, Phone, Plus, Printer, ScanLine, Store, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRun } from '../../hooks/useOrder';
import { useOrderActions } from '../../hooks/useOrderActions';
import { useProducts } from '../../hooks/useProducts';
import { givenOf, gotOf, missingOf } from '../../lib/bags';
import { isHome, messageFor, moneyNow, nameOf, nowOf, priceOf } from '../../lib/orders';
import { formatPrice } from '../../lib/pricing';
import { isCounted } from '../../lib/stock';
import InvoiceSheet from '../invoices/InvoiceSheet';
import Thumb from '../Thumb';
import { printBox, printGather } from './printOrder';
import { InfoSheet, LineSheet, PaySheet, PickArticle } from './sheets';
import { Code, phoneText, s, soft, Tag, yellow } from './ui';

const FEW = 5; // lines shown at first when nothing is wrong with the others
const outside = { target: '_blank', rel: 'noopener noreferrer' };

export default function OrderDetail({ order, closeTo = '/admin/commandes' }) {
  const { products } = useProducts();
  const { isAdmin } = useAuth();
  const actions = useOrderActions();
  const navigate = useNavigate();
  const { busy, run } = useRun();
  const [sheet, setSheet] = useState(null);
  const [all, setAll] = useState(false);
  const [hold, setHold] = useState(true);
  const { step, lacks, lines } = order;
  const id = order.id;
  const byId = new Map(products.map(p => [p.id, p]));
  const lacking = new Set(lacks.map(l => l.key));
  const close = () => setSheet(null);
  const home = isHome(order);
  const live = step !== 'done';
  const calling = step === 'call' || step === 'wait';
  // Waiting for everything makes no sense when nothing else is left to take.
  const others = lines.some(l => givenOf(l) < l.quantity && !lacking.has(l.key));
  const holding = lacks.length > 0 && (hold || !others);
  const now = moneyNow(order);
  const books = lacks.every(l => l.book);
  const them = lacks.length > 1 ? (books ? 'les livres' : 'ces articles') : books ? 'le livre' : 'cet article';
  const payable = step === 'ready' ? now.due : order.total - (order.sales || []).reduce((t, x) => t + x.total, 0);

  // First what needs a decision, then what the client changed.
  // Given ones come last; what was waited for and is here now comes first.
  const given = l => givenOf(l) >= l.quantity;
  const arrived = l => order.hold && !given(l) && !lacking.has(l.key) && missingOf(l) > 0;
  const rank = l => (given(l) ? 4 : arrived(l) || lacking.has(l.key) && !l.later ? 0 : l.asked && !l.later ? 1 : l.later ? 3 : 2);
  const sorted = [...lines].sort((a, b) => rank(a) - rank(b));
  const important = sorted.filter(l => rank(l) < 2).length;
  const shown = all ? sorted : sorted.slice(0, Math.max(FEW, important));
  const leftOut = (order.items || []).flatMap(i => i.leftOut || []);
  const lists = (order.items || []).filter(i => i.components);

  async function cancel() {
    const some = lines.some(l => givenOf(l) > 0);
    if (!window.confirm(some ? 'Annuler ce qui reste à donner ? Ce qui est payé ne change pas.' : 'Annuler cette commande ? Les articles préparés retournent au stock.')) return;
    if (await run(() => actions.cancel(id), 'Commande annulée')) navigate(closeTo);
  }
  function whatsapp() {
    window.open(messageFor(order, step, lacks), '_blank', 'noopener');
    if (step === 'call') run(() => actions.noAnswer(id));
  }
  async function confirm() {
    if (await run(() => actions.confirm(id, { hold: holding, lacking: [...lacking] }), holding ? 'En attente. Elle revient ici quand tout est là.' : 'Commande confirmée')) navigate(closeTo);
  }

  const row = l => {
    const p = byId.get(l.productId);
    const bad = lacking.has(l.key) && live && !l.later;
    const gone = given(l);
    const inside = missingOf(l) === 0;
    return (
      <li key={l.key} className={`border-t border-[#E4EAF4] px-3.5 py-3 flex flex-col gap-2.5 ${bad ? 'bg-[#FFF0E6]' : l.asked ? 'bg-[#FFF8E3]' : ''}`}>
        <button disabled={!live || gone} onClick={() => setSheet({ line: l.key })} className="w-full min-h-[52px] flex items-center gap-3 text-left">
          <Thumb src={p?.mainImage} className="w-[52px] h-[52px]" />
          <span className="flex-1 min-w-0">
            <span className="block text-[17px] font-extrabold leading-snug"><bdi>{nameOf(l)}</bdi></span>
            {bad && <span className="block text-[15px] font-black text-[#A33B00]">{l.lost != null ? 'Pas trouvé en rayon' : p && !isCounted(p) ? 'Jamais compté, à vérifier en rayon' : gotOf(l) ? `${gotOf(l)} sur ${l.quantity}` : 'Pas en stock'}</span>}
            {l.asked && <span className="block text-[15px] font-bold text-[#52617A]">À la place de : <bdi>{l.asked}</bdi></span>}
            {live && step === 'call' && arrived(l) && lines.some(given) && <span className="block text-[15px] font-extrabold text-[#1B6B3A]">Arrivé</span>}
            {live && !calling && !bad && !gone && <span className={`block text-[15px] font-bold ${inside ? 'text-[#1B6B3A]' : 'text-[#52617A]'}`}>{inside ? 'Dans le carton' : l.later ? 'Plus tard' : 'À prendre'}</span>}
            {gone && live && <span className="block text-[15px] font-extrabold text-[#1B6B3A]">Déjà donné</span>}
          </span>
          <span className="text-right shrink-0 tabular-nums"><span className="block text-[17px] font-black">{formatPrice(priceOf(l))}</span>{l.quantity > 1 && <span className="block text-[15px] font-bold text-[#52617A]">{l.quantity} pièces</span>}</span>
        </button>
        {bad && calling && (
          <div role="group" aria-label={`Que veut le client pour ${nameOf(l)} ?`} className="grid grid-cols-3 gap-2">
            <span className="min-h-12 px-1 rounded-xl bg-[#14213D] text-white text-[16px] font-extrabold grid place-items-center">Il attend</span>
            <button disabled={busy} onClick={() => setSheet({ replace: l.key })} className="press min-h-12 px-1 rounded-xl border-2 border-[#C9D5E8] bg-white text-[16px] font-extrabold">Remplacer</button>
            <button disabled={busy || lines.length < 2} onClick={() => run(() => actions.drop(id, l.key))} className="press min-h-12 px-1 rounded-xl border-2 border-[#C9D5E8] bg-white text-[16px] font-extrabold disabled:opacity-50">Retirer</button>
            {p && (l.lost != null || !isCounted(p)) && <button disabled={busy} onClick={() => run(() => actions.haveIt(id, l.key))} className="press col-span-3 min-h-12 rounded-xl border-2 border-[#C9D5E8] bg-white text-[16px] font-extrabold">On l'a, j'ai vérifié</button>}
          </div>
        )}
      </li>
    );
  };
  const line = lines.find(l => l.key === (sheet?.line || sheet?.replace));

  return (
    <section aria-label={`Commande de ${order.clientName}`} className="h-full lg:h-auto lg:max-h-full flex flex-col lg:bg-white lg:rounded-[20px] overflow-hidden text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white lg:bg-white lg:text-[#14213D] px-3.5 lg:px-5 py-3.5 lg:py-4 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <Link to={closeTo} aria-label="Retour" className="lg:hidden press w-11 h-11 -ml-2 grid place-items-center"><ArrowLeft size={25} /></Link>
          <Code order={order} className="text-[23px] !self-center" />
          <div className="flex-1 min-w-0"><h2 className="text-[23px] lg:text-[25px] font-black leading-tight"><bdi>{order.clientName}</bdi></h2><p className="text-[15px] font-bold text-[#DCE8FA] lg:text-[#52617A] tabular-nums">{phoneText(order.clientPhone)}</p></div>
          {live && <button onClick={whatsapp} className={`${soft} hidden lg:flex`}><MessageCircle size={20} /> {step === 'ready' ? 'Dire que c\'est prêt' : 'WhatsApp'}</button>}
          {live && <button onClick={() => setSheet({ info: true })} aria-label="Changer le client ou la livraison" className="press w-11 h-11 shrink-0 rounded-xl grid place-items-center bg-white/15 lg:bg-[#EAF0FA] lg:text-[#0D47A1]"><Pencil size={20} /></button>}
        </div>
        {live && <div className="lg:hidden grid grid-cols-2 gap-2.5">
          <a href={`tel:${order.clientPhone}`} className="press min-h-[52px] rounded-2xl bg-white text-[#0D47A1] text-[17px] font-black flex items-center justify-center gap-2"><Phone size={21} /> Appeler</a>
          <button onClick={whatsapp} className="press min-h-[52px] rounded-2xl bg-[#2A5DB0] text-white text-[17px] font-black flex items-center justify-center gap-2"><MessageCircle size={21} /> {step === 'ready' ? 'C\'est prêt' : 'WhatsApp'}</button>
        </div>}
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto lg:border-t border-[#E4EAF4]">
        <div className="p-3.5 lg:p-0 flex flex-col gap-3.5 lg:gap-0">
          <div className="bg-white rounded-[18px] lg:rounded-none px-4 lg:px-5 py-3.5 lg:py-2.5 flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-1 lg:gap-x-3">
            <p className="flex items-center gap-2 text-[17px] font-extrabold">{home ? <Truck size={21} className="text-[#0D47A1] shrink-0" /> : <Store size={21} className="text-[#0D47A1] shrink-0" />}{home ? <>Livraison{order.city ? ` à ${order.city}` : ''}{order.deliveryFee > 0 && `, ${formatPrice(order.deliveryFee)}`}</> : 'Il vient au magasin'}</p>
            {home && order.addressNote && <p className="text-[16px] font-bold text-[#52617A]"><bdi>{order.addressNote}</bdi></p>}
            {home && order.gpsCoords?.lat && <a href={`https://www.google.com/maps?q=${order.gpsCoords.lat},${order.gpsCoords.lng}`} {...outside} className="min-h-11 self-start inline-flex items-center gap-1.5 text-[16px] font-extrabold text-[#0D47A1] underline underline-offset-4"><MapPin size={18} /> Voir sur la carte</a>}
            {live && <div className="lg:hidden empty:hidden"><Tag order={order} /></div>}
          </div>

          <div>
            {lists.length > 0 && <h3 className="px-1 lg:px-5 pb-2 lg:pt-1 text-[18px] font-black"><bdi>{lists.map(i => [i.name, i.variantLabel].filter(Boolean).join(', ')).join(' + ')}</bdi></h3>}
            <ul className="bg-white rounded-[18px] lg:rounded-none overflow-hidden">
              {shown.map(row)}
              {sorted.length > shown.length && <li className="border-t border-[#E4EAF4]"><button onClick={() => setAll(true)} className="press w-full min-h-[52px] text-[16px] font-black text-[#0D47A1]">Voir les {sorted.length - shown.length} autres articles</button></li>}
              {live && <li className="border-t border-[#E4EAF4]"><button onClick={() => setSheet({ add: true })} className="press w-full min-h-[52px] text-[16px] font-black text-[#0D47A1] flex items-center justify-center gap-2"><Plus size={20} /> Ajouter un article</button></li>}
            </ul>
            {live && order.dropped?.length > 0 && <ul className="mt-2.5 px-1 lg:px-5">{order.dropped.map(l => <li key={l.key} className="min-h-11 flex items-center gap-3 text-[15px] font-bold text-[#52617A]"><span className="flex-1 min-w-0">Retiré : <bdi>{nameOf(l)}</bdi></span><button disabled={busy} onClick={() => run(() => actions.restore(id, l.key))} className="press min-h-11 px-2 text-[16px] font-extrabold text-[#0D47A1]">Remettre</button></li>)}</ul>}
            {leftOut.length > 0 && <p className="px-1 lg:px-5 py-2.5 text-[15px] font-bold text-[#52617A]">Déjà à la maison : <bdi>{leftOut.join(', ')}</bdi></p>}
          </div>
          {order.sales?.length > 0 && <ul className="bg-white rounded-[18px] lg:rounded-none px-4 lg:px-5 py-2 text-[16px] font-bold">{order.sales.map(x => <li key={x.id}><Link to={`/admin/ventes?vente=${x.id}`} className="min-h-11 flex items-center justify-between gap-3 text-[#0D47A1]"><span className="underline underline-offset-4">Payé, {new Date(x.at).toLocaleDateString('fr-FR')}</span><b className="tabular-nums">{formatPrice(x.total)}</b></Link></li>)}</ul>}
          {live && <button disabled={busy} onClick={cancel} className="press self-start min-h-11 px-1 lg:px-5 lg:mb-3 text-[16px] font-extrabold text-[#B3261E]">{lines.some(l => givenOf(l) > 0) ? 'Annuler le reste' : 'Annuler la commande'}</button>}
          {!live && isAdmin && order.status === 'cancelled' && <button disabled={busy} onClick={async () => { if (window.confirm('Effacer cette commande ? On ne la reverra plus.') && await run(() => actions.remove(id), 'Commande effacée')) navigate(closeTo); }} className="press self-start min-h-11 px-1 lg:px-5 lg:mb-3 text-[16px] font-extrabold text-[#B3261E]">Effacer</button>}
        </div>
      </div>

      <footer className="shrink-0 bg-white border-t border-[#E4EAF4] px-3.5 lg:px-5 pt-3 pb-3.5 flex flex-col gap-2.5">
        {calling && lacks.length > 0 && others && (
          <div role="group" aria-label="Quand livrer" className="flex flex-col">
            {[[true, `Tout ensemble, quand ${lacks.length > 1 ? 'ils arrivent' : 'il arrive'}`], [false, `Le reste maintenant, ${them} après`]].map(([v, l]) => (
              <button key={l} aria-pressed={hold === v} onClick={() => setHold(v)} className="press min-h-11 flex items-center gap-3 text-left text-[16px] font-extrabold"><span className={`w-6 h-6 shrink-0 rounded-full ${hold === v ? 'border-[7px] border-[#0D47A1]' : 'border-2 border-[#8A9BB5]'}`} />{l}</button>
            ))}
          </div>
        )}
        {calling && lacks.length > 0 && !holding && order.deliveryFee > 0 && <p className="text-[15px] font-bold text-[#A33B00]">Dites-lui : il paiera encore {formatPrice(order.deliveryFee)} pour la deuxième livraison.</p>}
        <div className="flex items-baseline justify-between gap-3"><span className="text-[16px] font-extrabold text-[#52617A]">{live ? step === 'ready' ? 'À recevoir' : 'À payer' : 'Total'}</span><span className="text-[28px] font-black tracking-tight tabular-nums">{formatPrice(live ? payable : order.total)}</span></div>
        {step === 'call' && <div className="flex gap-2.5"><button disabled={busy} onClick={confirm} className={`${yellow} flex-1`}>{holding ? 'Mettre en attente' : 'Le client confirme'}</button></div>}
        {step === 'wait' && !holding && <button disabled={busy} onClick={confirm} className={yellow}>Préparer le reste maintenant</button>}
        {step === 'pack' && <>
          <Link to={`/admin/commandes/${id}/preparer`} className={yellow}><ScanLine size={22} /> {nowOf(lines).some(l => gotOf(l) > givenOf(l)) ? 'Continuer à préparer' : 'Préparer en scannant'}</Link>
          <button onClick={() => printGather([order], products)} className={soft}><Printer size={19} /> Papier pour préparer</button>
        </>}
        {step === 'ready' && <>
          <button disabled={busy} onClick={() => setSheet({ pay: order })} className={yellow}>{home ? 'Livrée et payée' : 'Encaisser'}</button>
          <div className="grid grid-cols-2 gap-2.5"><button onClick={() => printBox(order)} className={soft}><Printer size={19} /> Ticket</button><button disabled={busy} onClick={() => run(() => actions.unready(id))} className={soft}>Pas encore prête</button></div>
        </>}
      </footer>

      {sheet?.line && line && <LineSheet line={line} last={lines.length < 2} busy={busy} onClose={close} onReplace={() => setSheet({ replace: line.key })} onQuantity={async n => { if (await run(() => actions.setQuantity(id, line.key, n))) close(); }} onDrop={async () => { if (await run(() => actions.drop(id, line.key))) close(); }} />}
      {sheet?.replace && line && <PickArticle line={line} onClose={close} onPick={async (p, v) => { if (await run(() => actions.replace(id, line.key, p, v))) close(); }} />}
      {sheet?.add && <PickArticle onClose={close} onPick={async (p, v) => { if (await run(() => actions.add(id, p, v), 'Ajouté')) close(); }} />}
      {sheet?.info && <InfoSheet order={order} busy={busy} onClose={close} onSave={async info => { if (await run(() => actions.setInfo(id, info))) close(); }} />}
      {sheet?.pay && <PaySheet order={sheet.pay} busy={busy} onClose={() => { close(); if (!live) navigate(closeTo); }} onPay={d => run(() => actions.handOver(id, d))} onInvoice={sale => setSheet({ invoice: sale })} />}
      {sheet?.invoice && <InvoiceSheet sales={[sheet.invoice]} onClose={close} />}
      <span className="sr-only">{lacks.length > 0 && `${lacks.length} article${s(lacks.length)} manquant${s(lacks.length)}`}</span>
    </section>
  );
}
