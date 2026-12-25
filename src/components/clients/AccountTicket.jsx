import { formatPrice } from '../../lib/pricing';

const day = s => (s?.seconds ? new Date(s.seconds * 1000).toLocaleDateString('fr-FR') : '');

function Row({ a, b, big }) {
  return (
    <div className={`flex justify-between gap-3 ${big ? 'text-[17px] font-black' : ''}`}>
      <span className="min-w-0 break-words"><bdi>{a}</bdi></span><span className="shrink-0">{b}</span>
    </div>
  );
}
const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;

// 80mm ticket: a list of bons and, if given, one line per article (a
// statement), or the payment that settled them (a receipt).
export default function AccountTicket({ title, client, bons, items, due, payment }) {
  return (
    <div className="ticket-receipt w-[300px] bg-white text-black p-2 text-[13px] font-bold leading-[1.35]">
      <div className="text-center text-[19px] font-black">younasser.</div>
      <div className="text-center text-[17px] font-black">{title}</div>
      <div className="mt-1 text-[16px] font-black"><bdi>{client.name}</bdi></div>
      <div>{new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      <Rule />
      {bons.map(b => <Row key={b.id} a={[b.number || b.saleNumber, day(b.createdAt)].filter(Boolean).join('  ')} b={formatPrice(b.due ?? b.dueAmount)} />)}
      {items && <Rule />}
      {items?.map((i, n) => <Row key={n} a={`${i.qty}x ${i.name}${i.variantLabel ? ` ${i.variantLabel}` : ''}`} b={formatPrice(i.totalPrice)} />)}
      <Rule />
      <Row a={payment ? 'TOTAL' : 'RESTE À PAYER'} b={formatPrice(due)} big />
      {payment?.discount > 0 && <Row a="Remise" b={`-${formatPrice(payment.discount)}`} />}
      {payment && <Row a={payment.amount < 0 ? 'RENDU' : 'PAYÉ'} b={formatPrice(Math.abs(payment.amount))} big />}
      {payment && <Row a="RESTE" b={formatPrice(payment.left)} big />}
      <div className="text-center mt-2">Merci!</div>
      <div className="text-center">younasser.ma | 07 06 44 75 25</div>
    </div>
  );
}
