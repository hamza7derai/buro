import { Check } from 'lucide-react';
import { missingOf } from '../../lib/bags';
import { ORDER_STATUS_FLOW } from '../../lib/orderStatus';

export function stepsOf(order) {
  const pickup = order.deliveryMethod === 'pickup';
  return { pending: 'Commande envoyée', confirmed: 'Confirmée par la boutique', preparing: 'En préparation', shipping: pickup ? 'Prête au magasin' : 'Prête, on vous livre', delivered: pickup ? 'Retirée' : 'Livrée' };
}
export const statusText = order => (order.status === 'cancelled' ? 'Annulée' : stepsOf(order)[order.status] || 'Commande envoyée');

// The client chose to wait for something that is not in the shop yet.
function waitedFor(order) {
  const lines = (order.lines || []).filter(l => (order.hold || l.later) && missingOf(l) > 0);
  return lines.length && ['confirmed', 'preparing', 'shipping'].includes(order.status) ? <>On attend : <bdi className="font-extrabold">{lines.map(l => l.name).join(', ')}</bdi>. On vous appelle dès que c'est là.</> : null;
}

export default function OrderSteps({ order }) {
  if (order.status === 'cancelled') return <p className="text-[17px] font-extrabold text-danger">Cette commande est annulée.</p>;
  const at = Math.max(0, ORDER_STATUS_FLOW.indexOf(order.status));
  const names = stepsOf(order);
  const awaited = waitedFor(order);
  return (
    <>{awaited && <p className="rounded-[18px] bg-[#FFF8E3] px-4 py-3 text-[17px] font-bold">{awaited}</p>}
    <ol>{ORDER_STATUS_FLOW.map((s, i) => (
      <li key={s} aria-current={i === at ? 'step' : undefined} className={`min-h-11 flex items-center gap-3 text-[17px] ${i === at ? 'font-black' : 'font-bold'} ${i > at ? 'text-txt-2' : ''}`}>
        <span className={`w-7 h-7 shrink-0 rounded-full border-2 grid place-items-center text-white ${i <= at ? 'bg-[#0D47A1] border-[#0D47A1]' : 'bg-white border-[#9DB0CC]'}`}>{i <= at && <Check size={17} strokeWidth={3.5} />}</span>{names[s]}
      </li>
    ))}</ol></>
  );
}
