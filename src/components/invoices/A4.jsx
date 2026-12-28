import { COMPANY, amountInWords } from '../../lib/invoices';

// What the facture and the bon de livraison share: one block per A4 sheet.
const Lines = ({ list }) => list.map(x => <span key={x} className="block">{x}</span>);

export function A4Page({ title, number, client, date, payment, page, pages, note = '', mark = '', children }) {
  return (
    <section className="facture">
      <header>
        <div><div className="facture-logo">younasser<i className="dot" /></div><small>{COMPANY.slogan}</small></div>
        <div className="facture-title"><h1>{title}<i className="dot" /></h1><p>{number}</p></div>
      </header>
      <div className="facture-top">
        <div>
          <small>Client</small>
          <bdi className="facture-client">{client.name}</bdi>
          {client.address && <p><bdi>{client.address}</bdi></p>}
          {client.ice && <p>ICE {client.ice}</p>}
        </div>
        <div><small>Date</small><b>{date}</b></div>
        <div><small>Paiement</small><b>{payment}</b></div>
      </div>
      {children}
      {mark && <div className="facture-mark">{mark}</div>}
      <footer>
        <div className="facture-foot">
          <div><b>Adresse</b><Lines list={COMPANY.address} /></div>
          <div><b>Contact</b><Lines list={COMPANY.contact} /></div>
          <div><b>{COMPANY.name}</b><Lines list={COMPANY.legal} /></div>
        </div>
        <p><span>{note}</span><span>Page {page}/{pages}</span></p>
      </footer>
    </section>
  );
}

// The amount in words and the place for the stamp, next to the totals.
export function A4End({ intro, amount, children }) {
  const words = amountInWords(amount).toLowerCase();
  return (
    <div className="facture-end">
      <div>
        {amount > 0 && <p className="facture-words">{intro}<b>{words[0].toUpperCase() + words.slice(1)},{'\u00a0'}TTC</b></p>}
        <small className="facture-sign">Cachet et signature</small>
        <div className="facture-stamp" />
      </div>
      <div className="facture-totals">{children}</div>
    </div>
  );
}
