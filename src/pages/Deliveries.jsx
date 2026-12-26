import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ArrowLeft, MapPin, MessageCircle, Phone } from 'lucide-react';
import { db } from '../firebase';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import InvoiceSheet from '../components/invoices/InvoiceSheet';
import { DoneDrawing } from '../components/Drawings';
import { PaySheet } from '../components/orders/sheets';
import { Code, s, soft, Tag, yellow } from '../components/orders/ui';
import { useRun } from '../hooks/useOrder';
import { useOrderActions } from '../hooks/useOrderActions';
import { cents } from '../lib/bags';
import { isHome, messageFor, moneyNow, orderCode, titleOf } from '../lib/orders';
import { formatPrice } from '../lib/pricing';

// The round: who to deliver, what to receive, and the money to bring back.
export default function Deliveries() {
  const { orders, loading } = useOrderNotifications();
  const actions = useOrderActions();
  const { busy, run } = useRun();
  const [out, setOut] = useState([]); // delivered, the money is not back yet
  const [open, setOpen] = useState(null);
  const [sheet, setSheet] = useState(null);
  useEffect(() => onSnapshot(query(collection(db, 'orders'), where('cashOut', '>=', 0.01)), snap => setOut(snap.docs.map(d => ({ id: d.id, ...d.data() }))), err => console.error(err)), []);

  // A client who was not there goes to the end.
  const stops = orders.filter(o => o.step === 'ready' && isHome(o)).sort((a, b) => (a.missedAt || 0) - (b.missedAt || 0));
  const cash = cents(out.reduce((t, o) => t + (o.cashOut || 0), 0));
  const first = open || stops[0]?.id;
  const map = o => (o.gpsCoords?.lat ? `${o.gpsCoords.lat},${o.gpsCoords.lng}` : [o.addressNote, o.city || 'Marrakech'].filter(Boolean).join(', '));

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white px-3.5 md:px-6 py-4">
        <div className="max-w-[720px] mx-auto flex flex-col gap-3">
          <div className="flex items-center gap-2.5"><Link to="/admin/commandes" aria-label="Retour" className="press w-11 h-11 -ml-2 grid place-items-center"><ArrowLeft size={25} /></Link><h1 className="flex-1 text-[26px] font-black tracking-tight">Livraisons</h1><span className="text-[17px] font-extrabold">{stops.length ? `Reste ${stops.length}` : ''}</span></div>
          {cash > 0 && <div className="flex items-end justify-between gap-3"><div><p className="text-[16px] font-bold">Argent à rapporter</p><p className="text-[34px] font-black leading-tight tracking-tight tabular-nums">{formatPrice(cash)}</p></div><button disabled={busy} onClick={() => setSheet({ back: true })} className="press min-h-12 px-4 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black">Rendu au magasin</button></div>}
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[720px] mx-auto p-3.5 md:px-6 flex flex-col gap-3">
          {!loading && !stops.length && <div className="py-12 flex flex-col items-center gap-3 text-center"><DoneDrawing /><p className="text-[19px] font-extrabold">Rien à livrer</p></div>}
          {stops.map(o => {
            const big = o.id === first;
            const due = moneyNow(o).due;
            const top = <><Code order={o} /><span className="flex-1 min-w-0"><span className="block text-[20px] font-black leading-tight"><bdi>{o.clientName}</bdi></span><span className="block text-[16px] font-bold leading-snug"><bdi>{[o.addressNote, o.city !== 'Marrakech' && o.city].filter(Boolean).join(', ') || 'Position sur la carte'}</bdi></span></span></>;
            if (!big) return <button key={o.id} onClick={() => setOpen(o.id)} className="press bg-white rounded-[18px] p-4 flex flex-col gap-2.5 text-left"><span className="w-full flex gap-3">{top}</span><span className="w-full flex items-center justify-between gap-3"><Tag order={o} /><span className="ml-auto text-[21px] font-black tabular-nums">{formatPrice(due)}</span></span></button>;
            return (
              <article key={o.id} className="bg-white rounded-[18px] p-4 flex flex-col gap-3.5">
                <div className="flex gap-3">{top}</div>
                <p className="text-[16px] font-bold text-[#52617A]"><bdi>{titleOf(o)}</bdi></p>
                <Tag order={o} />
                <div className="grid grid-cols-3 gap-2.5">
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(map(o))}`} target="_blank" rel="noopener noreferrer" className={`${soft} !px-1 !gap-1.5`}><MapPin size={20} /> Route</a>
                  <a href={`tel:${o.clientPhone}`} className={`${soft} !px-1 !gap-1.5`}><Phone size={20} /> Appeler</a>
                  <a href={messageFor(o, 'ready', [])} target="_blank" rel="noopener noreferrer" className={`${soft} !px-1 !gap-1.5`}><MessageCircle size={20} /> Écrire</a>
                </div>
                <div className="rounded-2xl bg-[#FFF6DA] px-4 py-3"><p className="text-[16px] font-extrabold">À recevoir</p><p className="text-[38px] leading-tight font-black tracking-tight tabular-nums">{formatPrice(due)}</p></div>
                <button disabled={busy} onClick={() => setSheet({ pay: o })} className={`${yellow} !min-h-[60px]`}>Livrée et payée</button>
                <button disabled={busy} onClick={async () => { if (await run(() => actions.missed(o.id), 'Noté, elle passe à la fin')) setOpen(null); }} className="press min-h-11 text-[16px] font-extrabold text-[#0D47A1]">Le client n'est pas là</button>
              </article>
            );
          })}
        </div>
      </div>
      {sheet?.pay && <PaySheet order={sheet.pay} busy={busy} onPay={d => run(() => actions.handOver(sheet.pay.id, d))} onInvoice={sale => setSheet({ invoice: sale })} onClose={() => { setSheet(null); setOpen(null); }} />}
      {sheet?.invoice && <InvoiceSheet sales={[sheet.invoice]} onClose={() => setSheet(null)} />}
      {sheet?.back && (
        <div className="fixed inset-0 z-[60] bg-[#14213D]/50 flex items-end md:items-center justify-center" onClick={() => setSheet(null)}>
          <section role="dialog" aria-modal="true" aria-label="Rendu au magasin" onClick={e => e.stopPropagation()} className="sheet-up w-full md:max-w-[480px] max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl md:rounded-3xl p-5 flex flex-col gap-3.5">
            <h2 className="text-[23px] font-black">{out.length} livraison{s(out.length)}</h2>
            <ul>{out.map(o => <li key={o.id} className="min-h-11 py-1.5 border-t border-[#E4EAF4] flex items-center gap-3 text-[17px] font-bold"><b className="font-black">{orderCode(o)}</b><bdi className="flex-1 min-w-0">{o.clientName}</bdi><b className="font-black tabular-nums">{formatPrice(o.cashOut)}</b></li>)}</ul>
            <button disabled={busy} onClick={async () => { if (await run(() => actions.cashIn(out), 'Argent rendu')) setSheet(null); }} className={`${yellow} !min-h-16`}>{formatPrice(cash)} rendus au magasin</button>
            <button onClick={() => setSheet(null)} className={soft}>Pas encore</button>
          </section>
        </div>
      )}
    </div>
  );
}
