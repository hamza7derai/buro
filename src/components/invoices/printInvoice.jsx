import { printNodes } from '../../lib/printTickets';
import BonPage from './BonPage';
import InvoicePage from './InvoicePage';

export const printInvoice = (invoice, sample = false) => printNodes(<InvoicePage invoice={invoice} sample={sample} />);

export const printBon = (ticket, client) => printNodes(<BonPage ticket={ticket} client={client} />);
