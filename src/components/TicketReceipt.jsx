import { formatPrice } from '../lib/pricing';
import TicketLines from './TicketLines';
import { TicketFoot, TicketLogo, TicketRow, TicketTotal } from './TicketParts';

function fmtDateTime(d) {
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}, ${hh}h${min}`;
}

function paymentLabel(method) {
  if (method === 'cod') return 'Paiement à la livraison';
  return !method || method === 'Espèce' ? 'Espèces' : method;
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
    <div className="ticket-receipt">
      <div className="ticket-head">
        <div>
          <TicketLogo />
          <div>Librairie Younasser SARL</div>
        </div>
        {/* Desk: big, to tell apart tickets printed at the same time */}
        {desk && <span aria-label={`Poste ${desk}`} className="ticket-desk">{desk}</span>}
      </div>

      <div className="ticket-info">
        {copy && <div className="ticket-copy">{copy}</div>}
        <div className="ticket-row"><b>N° {ticketNumber || '—'}</b><span>{fmtDateTime(date)}</span></div>
        {clientName && !/^client comptoir$/i.test(clientName) && <div className="ticket-client"><bdi>{clientName}</bdi></div>}
        {isOnline && clientPhone && <div>{clientPhone}</div>}
        {isOnline && clientAddress && <div className="break-words"><bdi>{clientAddress}</bdi></div>}
      </div>

      {/* Full names: unpaid bons are counted by hand from them */}
      <TicketLines lines={items.map(i => ({
        qty: i.qty, label: i.kindLabel, name: i.name + (i.variantLabel ? ` — ${i.variantLabel}` : ''),
        price: i.unitPrice, total: i.totalPrice ?? i.unitPrice * i.qty,
      }))} />

      <div className="ticket-sum">
        {(isOnline || discountAmount > 0) && <TicketRow a="Sous-total" b={formatPrice(subtotal)} />}
        {isOnline && <TicketRow a="Livraison" b={deliveryFee ? formatPrice(deliveryFee) : 'Gratuite'} />}
        {discountAmount > 0 && <TicketRow a="Remise" b={`-${formatPrice(discountAmount)}`} />}
        {dueAmount !== 0 ? (
          <>
            <TicketRow a="Total" b={formatPrice(total)} />
            {paidAmount > 0 && <TicketRow a="Payé" b={formatPrice(paidAmount)} />}
            <TicketTotal a={dueAmount > 0 ? 'RESTE' : 'AVOIR'} value={Math.abs(dueAmount)} />
          </>
        ) : <TicketTotal a="TOTAL" value={total} />}
        {!isOnline && isCash && dueAmount === 0 && total < 0 && <TicketRow a="Remboursé" b={formatPrice(-total)} />}
        {!isOnline && isCash && dueAmount === 0 && total >= 0 && amountReceived != null && (
          <>
            <TicketRow a="Espèces" b={formatPrice(amountReceived)} />
            {change > 0 && <TicketRow a="Rendu" b={formatPrice(change)} />}
          </>
        )}
        {!isOnline && !isCash && <TicketRow a="Paiement" b={paymentLabel(paymentMethod)} />}
      </div>

      {!isOnline && <div dir="rtl" lang="ar" className="ticket-note">المقررات والأدوات المدرسية تباع بطلب من الزبون ولا نقبل تغييرها إلا خلال أجل 48 ساعة كحد أقصى مع الإدلاء بالوصل</div>}
      <TicketFoot thanks />
    </div>
  );
}
