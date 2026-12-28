import { formatPrice } from '../../lib/pricing';
import { TicketFoot, TicketLogo, TicketRow, TicketTotal } from '../TicketParts';

const day = s => (s?.seconds ? new Date(s.seconds * 1000).toLocaleDateString('fr-FR') : '');

function Row({ a, b }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="min-w-0 break-words"><bdi>{a}</bdi></span><span className="shrink-0">{b}</span>
    </div>
  );
}
const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;

// 80mm ticket: a list of bons and, if given, one line per article (a
// statement), or the payment that settled them (a receipt).
export default function AccountTicket({ title, client, bons, items, due, payment }) {
  return (
    <div className="ticket-receipt">
      <TicketLogo />
      <div className="mt-1.5 ticket-copy">{title}</div>
      <div className="ticket-client"><bdi>{client.name}</bdi></div>
      <div>{new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      <Rule />
      {bons.map(b => <Row key={b.id} a={[b.number || b.saleNumber, day(b.createdAt)].filter(Boolean).join('  ')} b={formatPrice(b.due ?? b.dueAmount)} />)}
      {items && <Rule />}
      {items?.map((i, n) => <Row key={n} a={`${i.qty}x ${i.name}${i.variantLabel ? ` ${i.variantLabel}` : ''}`} b={formatPrice(i.totalPrice)} />)}
      <Rule />
      {payment ? (
        <>
          <TicketRow a="TOTAL" b={formatPrice(due)} />
          {payment.discount > 0 && <TicketRow a="Remise" b={`-${formatPrice(payment.discount)}`} />}
          <TicketTotal a={payment.amount < 0 ? 'RENDU' : 'PAYÉ'} value={Math.abs(payment.amount)} />
          <div className="ticket-client ticket-row"><span>RESTE</span><span>{formatPrice(payment.left)}</span></div>
        </>
      ) : <TicketTotal a="RESTE" value={due} />}
      <TicketFoot thanks />
    </div>
  );
}
