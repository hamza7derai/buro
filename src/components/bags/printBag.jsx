import { bagCode, gotOf, missingOf, missingParts, totalOf } from '../../lib/bags';
import { shortGrade } from '../../lib/schoolLists';
import { formatPrice } from '../../lib/pricing';
import { printNodes } from '../../lib/printTickets';

const Rule = () => <div style={{ borderTop: '2px dashed #000', margin: '5px 0' }} />;
const Pair = ({ a, b, big }) => <div style={{ display: 'flex', justifyContent: 'space-between', ...(big && { fontSize: 19, fontWeight: 900 }) }}><span>{a}</span><span>{b}</span></div>;

// Clipped to the paper list: what is in the bag, the total, what is missing.
function TotalTicket({ bag, nameOf }) {
  const total = totalOf(bag);
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const inside = bag.lines.filter(l => gotOf(l) > 0);
  return (
    <div className="ticket-receipt">
      <div style={{ textAlign: 'center', fontSize: 80, lineHeight: 1, fontWeight: 900 }}>{bagCode(bag.number)}</div>
      {bag.name && <div style={{ textAlign: 'center', fontSize: 19, fontWeight: 900 }}><bdi>{bag.name}</bdi></div>}
      <div style={{ textAlign: 'center' }}><bdi>{[bag.schoolName, shortGrade(bag.grade)].filter(Boolean).join(' · ')}</bdi></div>
      {bag.phone && <div style={{ textAlign: 'center' }}>Tél : {bag.phone}</div>}
      {missing.length > 0 && (
        <div style={{ border: '3px solid #000', padding: '4px 6px', margin: '6px 0' }}>
          <div style={{ fontSize: 20, fontWeight: 900 }}>MANQUE</div>
          {missing.map((l, i) => <div key={i}>{missingOf(l)}x <bdi>{l.name}</bdi>{l.parts?.some(id => l.partsGot?.[id]) && <> (<bdi>{missingParts(l).map(nameOf).join(', ')}</bdi>)</>}</div>)}
        </div>
      )}
      <Rule />
      {inside.map((l, i) => <div key={i}><div>{gotOf(l)}x <bdi>{l.name}</bdi></div><div style={{ textAlign: 'right' }}>{formatPrice(gotOf(l) * l.unitPrice)}</div></div>)}
      <Rule />
      <Pair a={missing.length ? 'TOTAL AVEC MANQUE :' : 'TOTAL :'} b={formatPrice(total)} />
      <Pair a="AVANCE :" b={formatPrice(bag.paid || 0)} />
      <Pair big a={total - bag.paid < 0 ? 'À RENDRE :' : 'RESTE :'} b={formatPrice(Math.abs(total - (bag.paid || 0)))} />
      <div style={{ textAlign: 'center' }}>{new Date().toLocaleDateString('fr-FR')}</div>
    </div>
  );
}

export const printTotal = (bag, nameOf) => printNodes(<TotalTicket bag={bag} nameOf={nameOf} />);
