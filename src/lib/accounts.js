const cents = n => Math.round(n * 100) / 100;

export const isOpen = sale => !!sale.dueAmount && sale.status !== 'refunded';
export const saleTime = sale => sale.createdAt?.seconds ?? Infinity;
export const sumDue = sales => cents(sales.filter(isOpen).reduce((s, b) => s + b.dueAmount, 0));

// Shares one payment between several bons. For every bon, always:
//   total = paidAmount + discountGiven + creditUsed + dueAmount
// Bons in the client's favor (returns) are used first, then the discount, then
// the cash, each on the oldest bons. Whatever is missing stays due.
export function sharePayment(bons, discount, cash) {
  const sorted = [...bons].sort((a, b) => saleTime(a) - saleTime(b));
  const due = cents(sorted.reduce((s, b) => s + b.dueAmount, 0));
  const target = cents(due - discount);
  if (discount < 0 || (discount > 0 && discount > due)) throw new Error('discount');
  // Everything is settled at once when it is the shop that owes money.
  if (target <= 0 ? cash !== target : cash < 0 || cash > target) throw new Error('cash');

  const pot = {
    credit: cents(-sorted.filter(b => b.dueAmount < 0).reduce((s, b) => s + b.dueAmount, 0)),
    discount: cents(discount),
    cash: Math.max(0, cash),
  };
  const parts = sorted.filter(b => b.dueAmount > 0).map(b => {
    let left = b.dueAmount;
    const part = { id: b.id, credit: 0, discount: 0, cash: 0 };
    for (const kind of ['credit', 'discount', 'cash']) {
      const take = cents(Math.min(left, pot[kind]));
      part[kind] = take;
      pot[kind] = cents(pot[kind] - take);
      left = cents(left - take);
    }
    return part;
  });
  // What is left of the credit goes back to the client in cash.
  let back = pot.credit;
  sorted.filter(b => b.dueAmount < 0).forEach(b => {
    const paidBack = cents(Math.min(-b.dueAmount, back));
    back = cents(back - paidBack);
    parts.push({ id: b.id, credit: cents(b.dueAmount + paidBack), discount: 0, cash: paidBack ? -paidBack : 0 });
  });
  return { due, target, left: cents(target - cash), parts: parts.filter(p => p.credit || p.discount || p.cash) };
}

// The bon after one part of a payment. sign -1 takes the payment back.
export function applyPart(sale, part, sign = 1) {
  const paidAmount = cents((sale.paidAmount || 0) + sign * part.cash);
  const discountGiven = cents((sale.discountGiven || 0) + sign * part.discount);
  const creditUsed = cents((sale.creditUsed || 0) + sign * part.credit);
  const dueAmount = cents(sale.total - paidAmount - discountGiven - creditUsed);
  return {
    paidAmount, discountGiven, creditUsed, dueAmount,
    paymentStatus: dueAmount === 0 ? 'paid' : dueAmount === sale.total ? 'unpaid' : 'partial',
  };
}

// One line per article over several bons, returns taken off.
export function groupItems(items) {
  const groups = new Map();
  items.forEach(i => {
    const key = `${i.productId}|${i.name}|${i.variantLabel || ''}|${i.unitPrice}`;
    const g = groups.get(key) || { productId: i.productId || null, name: i.name, variantLabel: i.variantLabel || '', unitPrice: i.unitPrice, qty: 0, totalPrice: 0 };
    g.qty += i.quantity;
    g.totalPrice = cents(g.totalPrice + i.totalPrice);
    groups.set(key, g);
  });
  return [...groups.values()].filter(g => g.qty || g.totalPrice).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
