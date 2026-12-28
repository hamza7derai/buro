import { groupItems } from './accounts';

export const COMPANY = {
  name: 'Librairie Younasser SARL AU',
  slogan: "Tout pour l'école et le bureau",
  address: ['Magaz N°1, N°40, Quartier', 'Industriel Syba, Marrakech'],
  contact: ['06 66 86 90 23 / 08 08 68 18 63', 'contact@younasser.ma', 'younasser.ma'],
  legal: ['ICE 002948838000041, IF 50855999', 'RC 120433, Patente 45201203', 'CNSS 2935521'],
};

export const CASH_LIMIT = 5000;
export const STAMP_RATE = 0.0025; // droit de timbre, on cash
export const TVA_RATES = [0, 10, 20];

const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (list, key) => cents(list.reduce((s, x) => s + x[key], 0));

// 1 234,50 as printed on an A4 page
export const money = n => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export const invoiceNumber = (seq, year) => `FA${String(seq).padStart(6, '0')}/${String(year % 100).padStart(2, '0')}`;
export const invoiceId = (seq, year) => `${year}-${String(seq).padStart(6, '0')}`;
export const saleDiscount = sale => cents((sale.discountAmount || 0) + (sale.discountGiven || 0));

// Prices include the TVA. A discount is spread over the rates in proportion.
// What the client brought to the shop is not a sale: it stays out.
export function buildInvoice(items, discount = 0, rateOf = () => 0) {
  const lines = groupItems(items.filter(i => i.kind !== 'brought')).map(g => ({
    name: [g.name, g.variantLabel].filter(Boolean).join(' '),
    qty: g.qty,
    unitPrice: g.unitPrice,
    tva: rateOf(g.productId) || 0,
    total: g.totalPrice,
  }));
  const gross = sum(lines, 'total');
  const total = cents(gross - discount);

  const rates = [...new Set(lines.map(l => l.tva))].sort((a, b) => a - b);
  let left = total;
  const taxes = rates.map((rate, i) => {
    const part = sum(lines.filter(l => l.tva === rate), 'total');
    const ttc = i === rates.length - 1 ? left : cents(part - (gross ? discount * part / gross : 0));
    left = cents(left - ttc);
    const ht = cents(ttc / (1 + rate / 100));
    return { rate, ht, tva: cents(ttc - ht) };
  });
  const stamp = cents(total * STAMP_RATE);
  return { lines, gross, discount: cents(discount), taxes, totalHT: sum(taxes, 'ht'), totalTVA: sum(taxes, 'tva'), total, stamp, toPay: cents(total + stamp) };
}

// The oldest bons that fit together under the cash limit.
export function fitUnderLimit(sales, totalOf) {
  const kept = [];
  let total = 0;
  for (const s of sales) {
    const next = cents(total + totalOf(s));
    if (cents(next * (1 + STAMP_RATE)) > CASH_LIMIT) break;
    kept.push(s);
    total = next;
  }
  return kept;
}

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function under100(n, last) {
  if (n < 17) return UNITS[n];
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  const ten = Math.floor(n / 10);
  const rest = n - ([7, 9].includes(ten) ? ten - 1 : ten) * 10;
  if (rest === 0) return ten === 8 && last ? 'quatre-vingts' : TENS[ten];
  return `${TENS[ten]}${(rest === 1 || rest === 11) && ten < 8 ? ' et ' : '-'}${under100(rest)}`;
}

function under1000(n, last) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (!hundreds) return under100(rest, last);
  const start = hundreds === 1 ? 'cent' : `${UNITS[hundreds]} cent${!rest && last ? 's' : ''}`;
  return rest ? `${start} ${under100(rest, last)}` : start;
}

function words(n) {
  if (n < 1000) return under1000(n, true);
  if (n >= 1e6) {
    const m = Math.floor(n / 1e6);
    return [`${words(m)} million${m > 1 ? 's' : ''}`, n % 1e6 ? words(n % 1e6) : ''].filter(Boolean).join(' ');
  }
  const thousands = Math.floor(n / 1000);
  return [thousands === 1 ? 'mille' : `${under1000(thousands, false)} mille`, n % 1000 ? under1000(n % 1000, true) : ''].filter(Boolean).join(' ');
}

export function amountInWords(amount) {
  const all = Math.round(amount * 100);
  const dh = Math.floor(all / 100);
  const c = all % 100;
  return `${words(dh)} dirham${dh > 1 ? 's' : ''}${c ? ` et ${words(c)} centime${c > 1 ? 's' : ''}` : ''}`.toUpperCase();
}

// Cuts the lines into A4 pages. Heights are in mm, a little above the real ones.
const PAGE_ROOM = 182;
const TOTALS_ROOM = 63;
// About how wide a name prints, in px: the column holds 405.
const widthOf = s => [...s].reduce((w, c) => w + (c === ' ' ? 3.7 : /[A-ZÀ-Ý]/.test(c) ? 9.1 : 7.6), 0);
const rowHeight = (l, width) => 8.8 + 5.2 * (Math.max(1, Math.ceil(widthOf(l.name) / width)) - 1);

export function invoicePages(invoice, nameWidth = 405) {
  const totals = TOTALS_ROOM + (Math.max(0, invoice.taxes.length - 1) + (invoice.discount ? 1 : 0)) * 7.3;
  const pages = [[]];
  let used = 10; // the row of titles
  invoice.lines.forEach(l => {
    const h = rowHeight(l, nameWidth);
    if (used + h > PAGE_ROOM) { pages.push([]); used = 10; }
    pages.at(-1).push(l);
    used += h;
  });
  if (used + totals > PAGE_ROOM) {
    // The totals go on a new page, with the last line so it isn't empty.
    const page = pages.at(-1);
    pages.push(page.length > 1 ? [page.pop()] : []);
  }
  return pages;
}
