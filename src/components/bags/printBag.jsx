import { bagCode, gotOf, missingOf, missingParts, totalOf, unpricedOf } from '../../lib/bags';
import { shortGrade } from '../../lib/schoolLists';
import { formatPrice } from '../../lib/pricing';
import { printNodes } from '../../lib/printTickets';
import TicketLines from '../TicketLines';

const Pair = ({ a, b, big }) => <div style={{ display: 'flex', justifyContent: 'space-between', ...(big && { fontSize: 19, fontWeight: 900 }) }}><span>{a}</span><span>{b}</span></div>;
const rowOf = (l, qty, name = l.name) => ({ qty, name, label: l.oldPrice > l.unitPrice ? 'PROMO' : '', price: l.unitPrice, total: qty * l.unitPrice, unknown: !l.unitPrice });

// Clipped to the paper list: what is in the bag, the total, what is missing.
function TotalTicket({ bag, nameOf }) {
  const total = totalOf(bag);
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const inside = bag.lines.filter(l => gotOf(l) > 0);
  const unpriced = unpricedOf(bag).length;
  const nameMissing = l => (l.parts?.some(id => l.partsGot?.[id]) ? `${l.name} (${missingParts(l).map(nameOf).join(', ')})` : l.name);
  return (
    <div className="ticket-receipt">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <div style={{ fontSize: 58, lineHeight: 1, fontWeight: 900 }}>{bagCode(bag.number)}</div>
        <div style={{ minWidth: 0, flex: 1, fontSize: 13, lineHeight: 1.2 }}>
          {bag.name && <div style={{ fontSize: 16, fontWeight: 900 }}><bdi>{bag.name}</bdi></div>}
          <div><bdi>{[bag.schoolName, shortGrade(bag.grade)].filter(Boolean).join(' · ')}</bdi></div>
          {bag.phone && <div>{bag.phone}</div>}
          <div>{new Date().toLocaleDateString('fr-FR')}</div>
        </div>
      </div>
      {inside.length > 0 && <TicketLines lines={inside.map(l => rowOf(l, gotOf(l)))} />}
      {missing.length > 0 && (
        <div style={{ border: '3px solid #000', padding: '2px 3px', margin: '5px 0' }}>
          <div style={{ fontSize: 17, fontWeight: 900, lineHeight: 1.2 }}>MANQUE</div>
          <TicketLines head={false} lines={missing.map(l => rowOf(l, missingOf(l), nameMissing(l)))} />
        </div>
      )}
      <div className="ticket-sum">
        {unpriced > 0 && <div style={{ fontWeight: 900 }}>{unpriced} article{unpriced > 1 ? 's' : ''} sans prix, à ajouter au total</div>}
        <Pair a={missing.length ? 'TOTAL AVEC MANQUE' : 'TOTAL'} b={formatPrice(total)} />
        <Pair a="AVANCE" b={formatPrice(bag.paid || 0)} />
        <Pair big a={total - (bag.paid || 0) < 0 ? 'À RENDRE' : 'RESTE'} b={formatPrice(Math.abs(total - (bag.paid || 0)))} />
      </div>
    </div>
  );
}

export const printTotal = (bag, nameOf) => printNodes(<TotalTicket bag={bag} nameOf={nameOf} />);
