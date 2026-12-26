import { missingOf } from '../../lib/bags';
import { isHome, moneyNow, nameOf, nowOf, orderCode, priceOf, restOf } from '../../lib/orders';
import { formatPrice } from '../../lib/pricing';
import { printNodes, printTickets } from '../../lib/printTickets';
import TicketLines from '../TicketLines';

const Head = ({ order }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
    <div style={{ fontSize: 50, lineHeight: 1, fontWeight: 900 }}>{orderCode(order)}</div>
    <div style={{ minWidth: 0, flex: 1, fontSize: 13, lineHeight: 1.2 }}>
      <div style={{ fontSize: 16, fontWeight: 900 }}><bdi>{order.clientName}</bdi></div>
      <div>{order.clientPhone}</div>
      <div>{isHome(order) ? `À LIVRER${order.city ? `, ${order.city}` : ''}` : 'AU MAGASIN'}</div>
    </div>
  </div>
);
const Pair = ({ a, b, big }) => <div style={{ display: 'flex', justifyContent: 'space-between', ...(big && { fontSize: 19, fontWeight: 900 }) }}><span>{a}</span><span>{b}</span></div>;

// The paper a helper takes to the shelves: one box to tick per article, books
// first, then shelf by shelf.
function GatherSheet({ order, products }) {
  const byId = new Map(products.map(p => [p.id, p]));
  const shelf = l => [l.book ? '0' : '1', ...(byId.get(l.productId)?.categoryPath || []), nameOf(l)].join('|');
  const lines = nowOf(order.lines).filter(l => missingOf(l) > 0).sort((a, b) => shelf(a).localeCompare(shelf(b)));
  const groups = [['LIVRES', lines.filter(l => l.book)], ['FOURNITURES', lines.filter(l => !l.book)]].filter(([, l]) => l.length);
  const later = order.lines.filter(l => l.later);
  return (
    <div className="ticket-receipt">
      <Head order={order} />
      {groups.map(([title, rows]) => (
        <div key={title} style={{ marginTop: 6 }}>
          <div style={{ fontSize: 15, fontWeight: 900, borderBottom: '2px solid #000' }}>{title} ({rows.length})</div>
          {rows.map(l => (
            <div key={l.key} style={{ display: 'flex', gap: 7, alignItems: 'flex-start', padding: '4px 0', borderBottom: '1px solid #000', breakInside: 'avoid', fontSize: 14, fontWeight: 700, lineHeight: 1.15 }}>
              <span style={{ width: 17, height: 17, flexShrink: 0, border: '2px solid #000' }} />
              <span style={{ width: 28, flexShrink: 0, fontSize: 17, fontWeight: 900, lineHeight: 1 }}>{missingOf(l)}</span>
              <span style={{ flex: 1, minWidth: 0 }}><bdi>{nameOf(l)}</bdi></span>
            </div>
          ))}
        </div>
      ))}
      {later.length > 0 && <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700 }}>PAS CETTE FOIS : <bdi>{later.map(nameOf).join(', ')}</bdi></div>}
    </div>
  );
}

// Stuck on the box: who it is for, what is inside, what to receive.
function BoxTicket({ order }) {
  const m = moneyNow(order);
  const later = restOf(order.lines).filter(l => l.later && missingOf(l) > 0);
  const waiting = later.reduce((t, l) => t + priceOf(l, missingOf(l)), 0);
  return (
    <div className="ticket-receipt">
      <Head order={order} />
      {isHome(order) && order.addressNote && <div style={{ fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere', marginBottom: 4 }}><bdi>{order.addressNote}</bdi></div>}
      <TicketLines lines={m.given.map(l => ({ qty: l.now, name: nameOf(l), price: l.unitPrice, total: l.now * l.unitPrice, unknown: !l.unitPrice }))} />
      {later.length > 0 && (
        <div style={{ border: '3px solid #000', padding: '2px 3px', margin: '5px 0' }}>
          <div style={{ fontSize: 16, fontWeight: 900 }}>PLUS TARD, PAS PAYÉ</div>
          <TicketLines head={false} lines={later.map(l => ({ qty: missingOf(l), name: nameOf(l), price: l.unitPrice, total: priceOf(l, missingOf(l)) }))} />
        </div>
      )}
      <div className="ticket-sum">
        {m.discount > 0 && <Pair a="REMISE" b={`-${formatPrice(m.discount)}`} />}
        {m.fee > 0 && <Pair a="LIVRAISON" b={formatPrice(m.fee)} />}
        <Pair big a={waiting ? 'MAINTENANT' : 'À PAYER'} b={formatPrice(m.due)} />
        {waiting > 0 && <Pair a={`PLUS TARD${m.fee ? ' + LIVRAISON' : ''}`} b={formatPrice(waiting + m.fee)} />}
      </div>
      <div style={{ textAlign: 'center', fontSize: 13, marginTop: 4 }}>younasser.ma | 07 06 44 75 25</div>
    </div>
  );
}

export const printGather = (orders, products) => printNodes(orders.map(o => <GatherSheet key={o.id} order={o} products={products} />));
export const printBox = order => printNodes(<BoxTicket order={order} />);
export const printPaid = ({ sale, items }) => printTickets([{
  ticketNumber: sale.saleNumber, date: new Date(), clientName: sale.clientName,
  items: items.map(i => ({ name: i.name, variantLabel: i.variantLabel, qty: i.quantity, unitPrice: i.unitPrice, totalPrice: i.totalPrice })),
  subtotal: sale.subtotal, discountAmount: sale.discountAmount, total: sale.total, paymentMethod: 'Espèce',
}]);
