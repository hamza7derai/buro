import { getPrice } from './pricing';
import { toStockLines } from './stockMoves';

const cents = n => Math.round(n * 100) / 100;
const sameDay = (a, b) => a.toDateString() === b.toDateString();

// Changing a sale already made. Pure: the caisse shows it, useSaleEdit saves it.

export const paidOf = sale => sale.paidAmount ?? sale.total ?? 0;
// Money came after the sale, from the client's account.
export const paidLater = sale => !!sale.discountGiven || !!sale.creditUsed || paidOf(sale) > (sale.amountReceived ?? paidOf(sale));
// A bon on an account: what changes is what the client owes, not the drawer.
export const onAccount = sale => !!sale.dueAmount || paidLater(sale);

// Why a sale can't be changed, or ''.
export function editBlock(sale, now = new Date()) {
  if (sale.status === 'refunded') return 'Cette vente est remboursée.';
  if (sale.source && sale.source !== 'pos') return 'Cette vente se change dans sa commande ou son sac.';
  if (sale.invoiceNumber) return `Annulez d'abord la facture ${sale.invoiceNumber}.`;
  if (!sale.createdAt?.seconds) return "La vente n'est pas encore envoyée. Attendez le retour d'internet.";
  // The cash of that day is already counted: what moves today must be a sale of today.
  if (!onAccount(sale) && !sameDay(new Date(sale.createdAt.seconds * 1000), now)) return "Vente d'un autre jour, déjà payée. Faites un « Retour » à la caisse, pour que l'argent d'aujourd'hui soit juste.";
  return '';
}

// The saved articles, as lines of the caisse, at the price they were sold.
export function toCart(items, products, services) {
  return items.map(i => {
    const product = products.find(p => p.id === i.productId);
    const service = i.serviceId && services.find(s => s.id === i.serviceId);
    const [, name, extra] = (i.serviceId || (i.units || 1) > 1) && i.name.match(/^(.*) \(([^()]*)\)$/) || [null, i.name, ''];
    const price = i.unitPrice;
    return {
      productId: i.productId || null, variantId: i.variantId || null, name, variantLabel: i.variantLabel || '', barcode: i.barcode || '',
      priceSell: price, oldPrice: i.regularPrice || null, qty: Math.abs(i.quantity), units: i.units || 1, unitLabel: i.serviceId ? '' : extra,
      kind: i.kind || 'sale', remise: i.discountPercent || 0, image: product?.mainImage || '',
      usualPrice: i.priceTyped ? i.regularPrice || (product ? getPrice(product).price : price) : price, usualOld: i.priceTyped ? null : i.regularPrice || null, priceTyped: !!i.priceTyped,
      ...(i.serviceId && { serviceId: i.serviceId, note: extra, ...(service && { tiers: service.tiers }) }),
      ...(i.packId && { packId: i.packId, components: i.components }),
      ...(i.made && { made: true, components: i.components }),
    };
  });
}

// The money of the sale with its new total. `cash`: to ask for (+) or give back (-) now.
export function moneyOf(sale, total) {
  const given = (sale.discountGiven || 0) + (sale.creditUsed || 0);
  if (onAccount(sale)) {
    const paid = paidOf(sale);
    const due = cents(total - paid - given);
    return { cash: 0, fields: { paidAmount: paid, dueAmount: due, paymentStatus: due === 0 ? 'paid' : paid > 0 || given ? 'partial' : 'unpaid' } };
  }
  return { cash: cents(total - paidOf(sale)), fields: { paidAmount: total, dueAmount: 0, paymentStatus: 'paid', amountReceived: Math.max(total, 0), change: 0 } };
}

// What really leaves or comes back, by kind of movement: untouched lines move nothing.
export function stockDiff(before, after) {
  const groups = [['sale', i => i.kind !== 'brought'], ['brought', i => i.kind === 'brought']];
  return groups.flatMap(([kind, keep]) => {
    const by = new Map();
    [...toStockLines(before.filter(keep), 1), ...toStockLines(after.filter(keep), -1)].forEach(l => {
      const key = `${l.productId}/${l.variantId || ''}/${l.pack?.id || ''}`;
      const was = by.get(key);
      by.set(key, { ...l, delta: (was?.delta || 0) + l.delta, ...(l.pack && { pack: { ...l.pack, delta: (was?.pack.delta || 0) + l.pack.delta } }) });
    });
    const lines = [...by.values()].filter(l => l.delta);
    if (kind === 'brought') return lines.length ? [{ type: 'brought', lines }] : [];
    return [{ type: 'sale', lines: lines.filter(l => l.delta < 0) }, { type: 'return', lines: lines.filter(l => l.delta > 0) }].filter(g => g.lines.length);
  });
}
