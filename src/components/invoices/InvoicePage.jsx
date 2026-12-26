import { COMPANY, amountInWords, invoicePages } from '../../lib/invoices';

const money = n => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const day = v => (v?.seconds ? new Date(v.seconds * 1000) : new Date()).toLocaleDateString('fr-FR');

// One facture, one block per A4 sheet. `sample` prints it without a number.
export default function InvoicePage({ invoice, sample = false }) {
  const pages = invoicePages(invoice);
  return pages.map((lines, n) => (
    <section key={n} className="facture">
      <header>
        <div>
          <div className="facture-logo">younasser.</div>
          <div lang="ar" dir="rtl" className="facture-arabic">{COMPANY.arabic}</div>
        </div>
        <div className="facture-company"><b>{COMPANY.name}</b><span>{COMPANY.activity}</span></div>
      </header>

      <div className="facture-top">
        <div className="facture-box">
          <h1>{sample ? 'EXEMPLE' : <>Facture N° : {invoice.number}</>}</h1>
          <p>Date : <b>{day(invoice.createdAt)}</b></p>
          <p>Mode de paiement : <b>{invoice.paymentMethod || 'Espèce'}</b></p>
        </div>
        <div className="facture-box">
          <p>Client : <b><bdi>{invoice.clientName}</bdi></b></p>
          {invoice.clientAddress && <p>Adresse : <bdi>{invoice.clientAddress}</bdi></p>}
          {invoice.clientICE && <p>ICE : <b>{invoice.clientICE}</b></p>}
        </div>
      </div>

      {lines.length > 0 && (
        <table className="facture-lines">
          <thead><tr><th>Désignation</th><th>Qté</th><th>P.U TTC</th><th>TVA %</th><th>Total TTC</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i}><td dir="auto">{l.name}</td><td>{l.qty}</td><td>{money(l.unitPrice)}</td><td>{l.tva}</td><td><b>{money(l.total)}</b></td></tr>)}</tbody>
        </table>
      )}

      {n === pages.length - 1 && (
        <>
          <div className="facture-totals">
            <table>
              <thead><tr><th>Taux</th><th>Montant HT</th><th>Montant TVA</th></tr></thead>
              <tbody>{invoice.taxes.map(t => <tr key={t.rate}><td>TVA ({t.rate}%)</td><td>{money(t.ht)}</td><td>{money(t.tva)}</td></tr>)}</tbody>
            </table>
            <table>
              <tbody>
                {invoice.discount > 0 && <tr><td>Remise</td><td>-{money(invoice.discount)}</td></tr>}
                <tr><td>Total H.T</td><td>{money(invoice.totalHT)}</td></tr>
                <tr><td>Total TVA</td><td>{money(invoice.totalTVA)}</td></tr>
                <tr><td>Total TTC</td><td>{money(invoice.total)}</td></tr>
                <tr><td>Droit de timbre</td><td>{money(invoice.stamp)}</td></tr>
                <tr className="facture-pay"><td>Total à payer (DH)</td><td>{money(invoice.toPay)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="facture-words">Arrêtée la présente facture à la somme de :<b>{amountInWords(invoice.toPay)} (T.T.C)</b></p>
        </>
      )}

      {(sample || invoice.status === 'cancelled') && <div className="facture-mark">{sample ? 'EXEMPLE' : 'ANNULÉE'}</div>}
      <footer>
        <div>Page {n + 1}/{pages.length}</div>
        <p>Adresse : {COMPANY.address}</p>
        <p>Tél. : {COMPANY.phones} - Email : {COMPANY.email}</p>
        <p>{COMPANY.legal}</p>
      </footer>
    </section>
  ));
}
