import { Link } from 'react-router-dom';
import { orderCode, titleOf, tagOf, isHome, when } from '../../lib/orders';
import { formatPrice } from '../../lib/pricing';

export const yellow = 'press min-h-14 px-5 rounded-2xl bg-[#FFC107] text-[#14213D] text-[18px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50';
export const soft = 'press min-h-12 px-4 rounded-xl bg-[#EAF0FA] text-[#0D47A1] text-[16px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50';
export const phoneText = p => String(p || '').replace(/(\d\d)(?=\d)/g, '$1 ');
export const s = n => (n > 1 ? 's' : '');

const TONES = { bad: 'bg-[#FFF0E6] text-[#A33B00]', good: 'bg-[#DDF0E3] text-[#1B6B3A]', info: 'bg-[#EAF0FA] text-[#0D47A1]' };
export const STEPS = [['call', 'À appeler'], ['pack', 'À préparer'], ['ready', 'Prêtes'], ['wait', 'En attente']];
const NEXT = { call: 'Appeler', pack: 'Préparer', wait: 'Voir' };

export const WHY = {
  gone: "Cette commande est déjà terminée ou annulée", changed: 'La commande vient de changer sur un autre poste, regardez encore',
  nothing: '', offline: 'Il faut internet pour changer une commande',
};

export function Code({ order, className = 'text-[21px]' }) {
  return <span className={`shrink-0 self-start min-w-[58px] px-2 py-1 rounded-[10px] bg-[#14213D] text-white font-black text-center leading-tight tabular-nums ${className}`}>{orderCode(order) || '...'}</span>;
}

export function Tag({ order }) {
  const tag = order.step !== 'done' && tagOf(order, order.step, order.lacks);
  if (!tag) return null;
  return <span className={`inline-block px-2.5 py-1.5 rounded-[10px] text-[15px] font-extrabold leading-tight ${TONES[tag.tone]}`}><bdi>{tag.text}</bdi></span>;
}

const DONE = { delivered: 'Terminée', cancelled: 'Annulée' };

export function OrderCard({ order, open }) {
  const next = order.step === 'ready' ? (isHome(order) ? 'Livrer' : 'Encaisser') : NEXT[order.step];
  const at = order.createdAt?.seconds ? when(order.createdAt.seconds * 1000) : '';
  return (
    <Link to={`/admin/commandes/${order.id}`} aria-current={open ? 'true' : undefined} className={`press block bg-white rounded-[18px] p-3.5 border-[3px] ${open ? 'border-white lg:border-[#0D47A1]' : 'border-white'}`}>
      <span className="flex gap-3">
        <Code order={order} />
        <span className="flex-1 min-w-0">
          <span className="flex justify-between gap-2 text-[18px] font-black leading-snug"><bdi className="min-w-0">{order.clientName || 'Client'}</bdi><span className="whitespace-nowrap tabular-nums">{formatPrice(order.total)}</span></span>
          <span className="block text-[16px] font-bold leading-snug"><bdi>{titleOf(order)}</bdi></span>
          <span className="block text-[15px] font-bold text-[#52617A]">{[at, order.step === 'done' ? DONE[order.status] : isHome(order) ? 'à livrer' : 'au magasin'].filter(Boolean).join(', ')}</span>
        </span>
      </span>
      {(next || order.step !== 'done') && (
        <span className="mt-2.5 flex items-center gap-2.5 lg:mt-2">
          <span className="flex-1 min-w-0"><Tag order={order} /></span>
          {next && <span className="lg:hidden min-w-[112px] h-12 px-4 rounded-[14px] bg-[#FFC107] grid place-items-center text-[17px] font-black">{next}</span>}
        </span>
      )}
    </Link>
  );
}
