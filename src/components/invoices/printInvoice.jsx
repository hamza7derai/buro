import { printNodes } from '../../lib/printTickets';
import InvoicePage from './InvoicePage';

export const printInvoice = (invoice, sample = false) => printNodes(<InvoicePage invoice={invoice} sample={sample} />);
