import { bagCode, missingOf, totalOf } from '../../lib/bags';
import { shortGrade } from '../../lib/schoolLists';
import { formatPrice } from '../../lib/pricing';
import { printNodes } from '../../lib/printTickets';

const GENDER = { girl: 'Fille', boy: 'Garçon' };
const day = v => (v?.seconds ? new Date(v.seconds * 1000) : new Date()).toLocaleDateString('fr-FR');
const options = bag => [GENDER[bag.gender], bag.covering ? 'AVEC couverture' : 'Sans couverture', bag.supplies ? 'Avec fournitures' : 'SANS fournitures'].filter(Boolean).join(' · ');
const place = bag => [bag.schoolName, shortGrade(bag.grade)].filter(Boolean).join(' · ');

function Line() { return <div style={{ borderTop: '2px dashed #000', margin: '6px 0' }} />; }

function ParentTicket({ bag }) {
  return (
    <div className="ticket-receipt">
      <div style={{ textAlign: 'center', fontSize: 19, fontWeight: 900 }}>younasser.</div>
      <div style={{ textAlign: 'center' }}>Votre numéro</div>
      <div style={{ textAlign: 'center', fontSize: 64, lineHeight: 1.05, fontWeight: 900 }}>{bagCode(bag.number)}</div>
      <Line />
      <div style={{ fontSize: 17, fontWeight: 900 }}><bdi>{bag.name}</bdi></div>
      <div><bdi>{place(bag)}</bdi></div>
      <div>{options(bag)}</div>
      {bag.notes && <div><bdi>{bag.notes}</bdi></div>}
      <Line />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 900 }}><span>AVANCE :</span><span>{formatPrice(bag.paid || 0)}</span></div>
      <div>Le {day(bag.createdAt)}</div>
      <Line />
      <div style={{ textAlign: 'center' }}>Gardez ce ticket pour récupérer votre commande.</div>
      <div style={{ textAlign: 'center' }}>younasser.ma | 07 06 44 75 25</div>
    </div>
  );
}

function BagTicket({ bag }) {
  return (
    <div className="ticket-receipt">
      <div style={{ textAlign: 'center', fontSize: 88, lineHeight: 1, fontWeight: 900 }}>{bagCode(bag.number)}</div>
      <div style={{ fontSize: 22, fontWeight: 900, textAlign: 'center' }}><bdi>{bag.name}</bdi></div>
      <div style={{ fontSize: 18, fontWeight: 900, textAlign: 'center' }}><bdi>{place(bag)}</bdi></div>
      <Line />
      <div style={{ fontSize: 16 }}>{options(bag)}</div>
      {bag.phone && <div style={{ fontSize: 16 }}>Tél : {bag.phone}</div>}
      {bag.notes && <div style={{ fontSize: 16 }}><bdi>{bag.notes}</bdi></div>}
    </div>
  );
}

export const printBagTickets = bag => printNodes([<ParentTicket key="p" bag={bag} />, <BagTicket key="b" bag={bag} />]);

function Top({ bag }) {
  return (
    <div className="bag-top">
      <strong>{bagCode(bag.number)}</strong>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b><bdi>{bag.name}</bdi></b> {bag.phone && <> · {bag.phone}</>}<br />
        <bdi>{place(bag)}</bdi> · {options(bag)}<br />
        Avance : {formatPrice(bag.paid || 0)} · Total prévu : {formatPrice(totalOf(bag))} · {day(bag.createdAt)}
        {bag.notes && <><br />Note : <bdi>{bag.notes}</bdi></>}
      </div>
    </div>
  );
}

const ROWS = 34;

// The school's page with the number and details on top, or the plain list when
// the school gave no page.
export async function printBagList(bag) {
  if (bag.listImage) {
    const img = new Image();
    img.src = bag.listImage;
    await img.decode();
    printNodes(<div className="bag-page"><Top bag={bag} /><img src={bag.listImage} alt="" /></div>);
    return;
  }
  const pages = [];
  for (let i = 0; i < Math.max(1, bag.lines.length); i += ROWS) pages.push(bag.lines.slice(i, i + ROWS));
  printNodes(pages.map((lines, n) => (
    <div key={n} className="bag-page"><Top bag={bag} />
      <table><tbody>{lines.map((l, i) => <tr key={i}><td>{l.quantity}</td><td dir="auto">{(l.listText || l.name).slice(0, 80)}</td><td>{missingOf(l) ? '' : '✓'}</td></tr>)}</tbody></table>
    </div>
  )));
}
