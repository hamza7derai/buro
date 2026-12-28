import { invoicePages, money } from '../../lib/invoices';
import { A4End, A4Page } from './A4';

// The A4 bon de livraison: the same sale as its ticket, for a client who wants
// a stamped page. `ticket` = what printTickets() gets, items with their `code`.
export default function BonPage({ ticket, client }) {
  const { subtotal, discountAmount = 0, total, paidAmount, dueAmount = 0 } = ticket;
  const lines = ticket.items.map(i => ({ ...i, name: [i.kindLabel, i.name, i.variantLabel].filter(Boolean).join(' ') }));
  const pages = invoicePages({ lines, taxes: [], discount: discountAmount }, 345);
  return pages.map((page, n) => (
    <A4Page
      key={n} title="Bon de livraison" number={`N° ${ticket.ticketNumber}`} page={n + 1} pages={pages.length}
      client={client || { name: /^client comptoir$/i.test(ticket.clientName || 'Client comptoir') ? 'Client comptoir' : ticket.clientName }} date={ticket.date.toLocaleDateString('fr-FR')}
      payment={dueAmount > 0 ? 'Sur le compte' : 'Espèces'} note="Ce bon n'est pas une facture"
    >
      {page.length > 0 && (
        <table>
          <thead><tr><th>Réf.</th><th className="n">Désignation</th><th>Qté</th><th>Prix TTC</th><th>Total TTC</th></tr></thead>
          <tbody>{page.map((l, i) => <tr key={i}><td>{l.code}</td><td className="n" dir="auto">{l.name}</td><td>{l.qty}</td><td>{money(l.unitPrice)}</td><td><b>{money(l.totalPrice)}</b></td></tr>)}</tbody>
        </table>
      )}
      {n === pages.length - 1 && (
        <A4End intro="Arrêté le présent bon à la somme de" amount={total}>
          {discountAmount > 0 && <><p><span>Sous-total</span><b>{money(subtotal)}</b></p><p><span>Remise</span><b>-{money(discountAmount)}</b></p></>}
          <p className="facture-pay"><span>Total TTC</span><b>{money(total)} DH</b></p>
          {dueAmount !== 0 && paidAmount > 0 && <p><span>Payé</span><b>{money(paidAmount)}</b></p>}
          {dueAmount !== 0 && <p><span>{dueAmount > 0 ? 'Reste à payer' : 'Avoir'}</span><b>{money(Math.abs(dueAmount))}</b></p>}
        </A4End>
      )}
    </A4Page>
  ));
}
