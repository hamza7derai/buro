import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/latin-ext-700.css';
import TicketReceipt from '../components/TicketReceipt';

// Loaded in advance: printing does not wait for a font.
document.fonts?.load("700 13px 'Roboto Condensed'").catch(() => {});

// Prints one page per ticket, so the printer cuts between them. The tickets are
// drawn outside the app and removed afterwards.
export function printTickets(tickets) {
  printNodes(tickets.map((t, i) => <TicketReceipt key={i} {...t} />));
}

export function printNodes(nodes) {
  const host = document.createElement('div');
  host.className = 'print-root';
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(nodes));
  const clean = () => { root.unmount(); host.remove(); };
  window.addEventListener('afterprint', () => setTimeout(clean), { once: true });
  window.print();
}

// A paid sale prints once. An unpaid one prints twice: the client's copy, and
// the shop's for the envelope.
export function saleCopies(ticket) {
  return ticket.dueAmount ? [{ ...ticket, copy: 'Copie client' }, { ...ticket, copy: 'Copie magasin' }] : [ticket];
}
