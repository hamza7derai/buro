function toMillis(value) {
  if (!value) return null;
  if (typeof value === 'object' && typeof value.toMillis === 'function') return value.toMillis();
  return new Date(value).getTime();
}

export function isPromoActive(promo) {
  if (!promo?.enabled || !promo.promoPrice) return false;
  const now = Date.now();
  const start = toMillis(promo.startDate);
  const end = toMillis(promo.endDate);
  if (start && now < start) return false;
  if (end && now > end) return false;
  return true;
}

// The price of today, everywhere (site, caisse, bags, packs), and the crossed-out
// old price during a promotion (or null). A color sold at another price gets the
// same percentage off.
export function getPrice(product, variant = null) {
  // A pack that follows its articles (lib/compose.js): the lowest of their prices
  // of today and its own promotion.
  if (product?.insidePrices) {
    const base = product.basePriceSell;
    const own = isPromoActive(product.promo) && product.promo.promoPrice < base ? product.promo.promoPrice : base;
    const price = Math.min(own, Math.round(product.insidePrices.reduce((s, x) => s + getPrice(x).price * x.quantity, 0) * 100) / 100);
    return { price, oldPrice: price < base ? base : null };
  }
  const base = product?.basePriceSell ?? 0;
  // A color saved without a price has the price of the product, never 0.
  const basePrice = variant?.priceSell > 0 ? variant.priceSell : base;
  if (isPromoActive(product?.promo) && product.promo.promoPrice < base && basePrice > 0) {
    const price = basePrice === base ? product.promo.promoPrice : Math.round((basePrice * product.promo.promoPrice / base) * 100) / 100;
    return { price, oldPrice: basePrice };
  }
  return { price: basePrice, oldPrice: null };
}

// Always shows 2 decimal places with a comma separator, e.g. formatPrice(986.8) -> "986,80 DH"
export function formatPrice(amount) {
  // "1 138,65 DH": the thousands are kept together by a space that never breaks.
  const [whole, cents] = (Math.round((Number(amount) || 0) * 100) / 100).toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, '\u00a0')},${cents} DH`;
}
