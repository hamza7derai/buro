import { COMPANY, amountInWords, invoicePages } from '../../lib/invoices';

const money = n => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const day = v => (v?.seconds ? new Date(v.seconds * 1000) : new Date()).toLocaleDateString('fr-FR');

const Lines = ({ list }) => list.map(x => <span key={x} className="block">{x}</span>);

// One facture, one block per A4 sheet. `sample` prints it without a number.
export default function InvoicePage({ invoice, sample = false }) {
  const pages = invoicePages(invoice);
  const words = amountInWords(invoice.toPay).toLowerCase();
  return pages.map((lines, n) => (
    <section key={n} className="facture">
      <header>
        <div><div className="facture-logo">younasser<i className="dot" /></div><small>{COMPANY.slogan}</small></div>
        <div className="facture-title"><h1>Facture<i className="dot" /></h1><p>{sample ? 'Exemple' : <>N° {invoice.number}</>}</p></div>
      </header>

      <div className="facture-top">
        <div>
          <small>Client</small>
          <bdi className="facture-client">{invoice.clientName}</bdi>
          {invoice.clientAddress && <p><bdi>{invoice.clientAddress}</bdi></p>}
          {invoice.clientICE && <p>ICE {invoice.clientICE}</p>}
        </div>
        <div><small>Date</small><b>{day(invoice.createdAt)}</b></div>
        <div><small>Paiement</small><b>{(invoice.paymentMethod || 'Espèce').replace(/^Espèce$/, 'Espèces')}</b></div>
      </div>

      {lines.length > 0 && (
        <table>
          <thead><tr><th>Désignation</th><th>Qté</th><th>Prix TTC</th><th>TVA</th><th>Total TTC</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i}><td dir="auto">{l.name}</td><td>{l.qty}</td><td>{money(l.unitPrice)}</td><td>{l.tva} %</td><td><b>{money(l.total)}</b></td></tr>)}</tbody>
        </table>
      )}

      {n === pages.length - 1 && (
        <div className="facture-end">
          <div>
            <p className="facture-words">Arrêtée la présente facture à la somme de<b>{words[0].toUpperCase() + words.slice(1)},{'\u00a0'}TTC</b></p>
            <div className="facture-stamp">Cachet et signature</div>
          </div>
          <div className="facture-totals">
            {invoice.discount > 0 && <p><span>Remise</span><b>-{money(invoice.discount)}</b></p>}
            <p><span>Total HT</span><b>{money(invoice.totalHT)}</b></p>
            {invoice.taxes.map(t => <p key={t.rate}><span>TVA {t.rate} %{invoice.taxes.length > 1 && ` sur ${money(t.ht)}`}</span><b>{money(t.tva)}</b></p>)}
            <p><span>Total TTC</span><b>{money(invoice.total)}</b></p>
            <p><span>Droit de timbre</span><b>{money(invoice.stamp)}</b></p>
            <p className="facture-pay"><span>Total à payer</span><b>{money(invoice.toPay)} DH</b></p>
          </div>
        </div>
      )}

      {(sample || invoice.status === 'cancelled') && <div className="facture-mark">{sample ? 'EXEMPLE' : 'ANNULÉE'}</div>}
      <footer>
        <div className="facture-foot">
          <div><b>Adresse</b><Lines list={COMPANY.address} /></div>
          <div><b>Contact</b><Lines list={COMPANY.contact} /></div>
          <div><b>{COMPANY.name}</b><Lines list={COMPANY.legal} /></div>
        </div>
        <p>Page {n + 1}/{pages.length}</p>
      </footer>
    </section>
  ));
}
