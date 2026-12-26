import { formatPrice } from '../lib/pricing';
import TicketLines from './TicketLines';

function fmtDateTime(d) {
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function paymentLabel(method) {
  if (method === 'cod') return 'Paiement à la livraison';
  return method || 'Espèce';
}

// Compact 80mm thermal-printer ticket (max ~42 chars/line). Printed with
// printTickets() from lib/printTickets.jsx.
export default function TicketReceipt({
  type = 'pos',
  ticketNumber,
  date,
  clientName,
  clientPhone,
  clientAddress,
  items = [],
  subtotal = 0,
  discountAmount = 0,
  deliveryFee = null,
  total = 0,
  paymentMethod,
  amountReceived = null,
  change = null,
  desk = null,
  copy = '',
  paidAmount = null,
  dueAmount = 0,
}) {
  const isOnline = type === 'online';
  const isCash = paymentMethod === 'Espèce';

  return (
    <div className="ticket-receipt w-[300px] mx-auto bg-white border border-dashed border-gray-300 rounded-lg p-2 text-[13px] font-bold leading-[1.35] text-[#1a1a2e]">
      {/* Desk: big, to tell apart tickets printed at the same time */}
      {(desk || copy) && (
        <div className="flex items-center justify-between mb-1">
          <span className="text-[18px] font-black">{copy}</span>
          {desk && <span aria-label={`Poste ${desk}`} className="text-[34px] leading-none font-black border-2 border-[#1a1a2e] rounded px-2 py-0.5">{desk}</span>}
        </div>
      )}

      {/* Header */}
      <div className="text-center">
        <div className="text-[19px] font-black">younasser.</div>
        <div className="text-[13px]">Librairie Younasser SARL</div>
      </div>

      {/* Info */}
      <div className="flex flex-wrap justify-between gap-x-2 mt-1">
        <span>N° {ticketNumber || '—'}</span>
        <span>{fmtDateTime(date)}</span>
      </div>
      <div>Client: {clientName || 'CLIENT COMPTOIR'}</div>
      {isOnline && clientPhone && <div>Tél: {clientPhone}</div>}
      {isOnline && clientAddress && <div className="break-words">Adresse: {clientAddress}</div>}

      {/* Items — full names: unpaid bons are counted by hand from them */}
      <div className="my-1">
        <TicketLines lines={items.map(i => ({
          qty: i.qty, label: i.kindLabel, name: i.name + (i.variantLabel ? ` — ${i.variantLabel}` : ''),
          price: i.unitPrice, total: i.totalPrice ?? i.unitPrice * i.qty,
        }))} />
      </div>

      <div className="ticket-sum">
      {/* Totals */}
      {(isOnline || discountAmount > 0) && <div className="flex justify-between">
        <span>Sous-total:</span><span>{formatPrice(subtotal)}</span>
      </div>}
      {isOnline && (
        <div className="flex justify-between">
          <span>Livraison:</span><span>{deliveryFee ? formatPrice(deliveryFee) : 'Gratuite'}</span>
        </div>
      )}
      {discountAmount > 0 && (
        <div className="flex justify-between">
          <span>Remise:</span><span>-{formatPrice(discountAmount)}</span>
        </div>
      )}
      <div className="flex justify-between text-[17px] font-black">
        <span>TOTAL:</span><span>{formatPrice(total)}</span>
      </div>

      {/* Payment */}
      {dueAmount !== 0 && (
        <div className="mt-1 border-2 border-[#1a1a2e] px-1.5 py-1 text-[16px] font-black">
          {paidAmount > 0 && <div className="flex justify-between"><span>PAYÉ:</span><span>{formatPrice(paidAmount)}</span></div>}
          <div className="flex justify-between"><span>{dueAmount > 0 ? 'RESTE:' : 'AVOIR:'}</span><span>{formatPrice(Math.abs(dueAmount))}</span></div>
        </div>
      )}
      {!isOnline && isCash && dueAmount === 0 && total < 0 && <div className="mt-0.5">Remboursé: {formatPrice(-total)}</div>}
      {!isOnline && isCash && dueAmount === 0 && total >= 0 && amountReceived != null && (
        <div className="mt-0.5">
          Espèce: {formatPrice(amountReceived)} | Rendu: {formatPrice(change ?? 0)}
        </div>
      )}
      {!isOnline && !isCash && (
        <div className="mt-0.5">Paiement: {paymentLabel(paymentMethod)}</div>
      )}

      </div>

      {/* Footer */}
      {!isOnline && <div dir="rtl" className="text-[12px] text-center leading-tight mt-1.5">المقررات والأدوات المدرسية تباع بطلب من الزبون ولا نقبل تغييرها إلا خلال أجل 48 ساعة كحد أقصى مع الإدلاء بالوصل</div>}
      <div className="text-center mt-1 font-semibold">Merci!</div>
      <div className="text-center text-[13px]">younasser.ma | 07 06 44 75 25</div>
    </div>
  );
}
