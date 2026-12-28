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
  copy = '',
  paidAmount = null,
  dueAmount = 0,
}) {
  const isOnline = type === 'online';
  const isCash = paymentMethod === 'Espèce';

  return (
    <div className="ticket-receipt">
      <TicketLogo />

      <div className="ticket-info">
        {copy && <div className="ticket-client">{copy}</div>}
        <TicketRow a="Ticket" b={ticketNumber || '—'} />
        <TicketRow a="Date" b={fmtDateTime(date)} />
        {clientName && !/^client comptoir$/i.test(clientName) && <TicketRow a="Client" b={<bdi>{clientName}</bdi>} />}
        {isOnline && clientPhone && <TicketRow a="Téléphone" b={clientPhone} />}
        {isOnline && clientAddress && <TicketRow a="Adresse" b={<bdi>{clientAddress}</bdi>} />}
      </div>

      {/* Full names: unpaid bons are counted by hand from them */}
      <TicketLines unit lines={items.map(i => ({
        qty: i.qty, label: i.kindLabel, name: i.name + (i.variantLabel ? ` — ${i.variantLabel}` : ''),
        price: i.unitPrice, total: i.totalPrice ?? i.unitPrice * i.qty,
      }))} />

      <div className="ticket-sum">
        {(isOnline || discountAmount > 0) && <TicketRow a="Sous-total" b={formatPrice(subtotal)} />}
        {isOnline && <TicketRow a="Livraison" b={deliveryFee ? formatPrice(deliveryFee) : 'Gratuite'} />}
        {discountAmount > 0 && <TicketRow a="Remise" b={`-${formatPrice(discountAmount)}`} />}
        <TicketTotal a="Total" value={total} />
        {dueAmount !== 0 && paidAmount > 0 && <TicketRow a="Payé" b={formatPrice(paidAmount)} />}
        {dueAmount !== 0 && <div className="ticket-row ticket-left"><span>{dueAmount > 0 ? 'Reste à payer' : 'Avoir'}</span><span>{formatPrice(Math.abs(dueAmount))}</span></div>}
        {!isOnline && isCash && dueAmount === 0 && total < 0 && <TicketRow a="Remboursé" b={formatPrice(-total)} />}
        {!isOnline && isCash && dueAmount === 0 && total >= 0 && amountReceived != null && change > 0 && (
          <>
            <TicketRow a="Espèces" b={formatPrice(amountReceived)} />
            <TicketRow a="Rendu" b={formatPrice(change)} />
          </>
        )}
        {!isOnline && !isCash && <TicketRow a="Paiement" b={paymentLabel(paymentMethod)} />}
      </div>

      <TicketFoot thanks />
    </div>
  );
}
