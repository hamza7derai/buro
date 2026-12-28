import { invoicePages, money } from '../../lib/invoices';
import { A4End, A4Page } from './A4';

const day = v => (v?.seconds ? new Date(v.seconds * 1000) : new Date()).toLocaleDateString('fr-FR');

// `sample` prints it without a number.
export default function InvoicePage({ invoice, sample = false }) {
  const pages = invoicePages(invoice);
  return pages.map((lines, n) => (
    <A4Page
      key={n} title="Facture" number={sample ? 'Exemple' : `N° ${invoice.number}`} page={n + 1} pages={pages.length}
      client={{ name: invoice.clientName, address: invoice.clientAddress, ice: invoice.clientICE }}
      date={day(invoice.createdAt)} payment={(invoice.paymentMethod || 'Espèce').replace(/^Espèce$/, 'Espèces')}
      mark={sample ? 'EXEMPLE' : invoice.status === 'cancelled' ? 'ANNULÉE' : ''}
    >
      {lines.length > 0 && (
        <table>
          <thead><tr><th className="n">Désignation</th><th>Qté</th><th>Prix TTC</th><th>TVA</th><th>Total TTC</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i}><td className="n" dir="auto">{l.name}</td><td>{l.qty}</td><td>{money(l.unitPrice)}</td><td>{l.tva} %</td><td><b>{money(l.total)}</b></td></tr>)}</tbody>
        </table>
      )}
      {n === pages.length - 1 && (
        <A4End intro="Arrêtée la présente facture à la somme de" amount={invoice.toPay}>
          {invoice.discount > 0 && <p><span>Remise</span><b>-{money(invoice.discount)}</b></p>}
          <p><span>Total HT</span><b>{money(invoice.totalHT)}</b></p>
          {invoice.taxes.map(t => <p key={t.rate}><span>TVA {t.rate} %{invoice.taxes.length > 1 && ` sur ${money(t.ht)}`}</span><b>{money(t.tva)}</b></p>)}
          <p><span>Total TTC</span><b>{money(invoice.total)}</b></p>
          <p><span>Droit de timbre</span><b>{money(invoice.stamp)}</b></p>
          <p className="facture-pay"><span>Total à payer</span><b>{money(invoice.toPay)} DH</b></p>
        </A4End>
      )}
    </A4Page>
  ));
}
