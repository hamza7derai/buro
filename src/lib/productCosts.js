// Buy prices are stored in /productCosts/{productId} (admin only), never on the
// public product: { basePriceCost, variants: { [variantId]: priceCost } }.
// Products saved before the move may still carry the old fields, so both
// readers fall back to them until the move on /admin/sauvegarde has run.

// A supplier's invoice gives a price and a discount: `listPrice`, `discount` (%).
export const buyPrice = (listPrice, discount) => Math.round((listPrice * (1 - (discount || 0) / 100) + Number.EPSILON) * 100) / 100;

// Both are kept next to the buy price they gave. If that one changed since (an
// order was received at another price), they no longer say anything.
export function supplierPrice(own) {
  if (!own?.listPrice || Math.abs(buyPrice(own.listPrice, own.discount) - (own.basePriceCost || 0)) > 0.011) return { listPrice: 0, discount: 0 };
  return { listPrice: own.listPrice, discount: own.discount || 0 };
}

export function resolveCost(costs, product, variant = null) {
  const own = costs?.[product?.id];
  if (variant) {
    const cost = own?.variants?.[variant.id] ?? variant.priceCost;
    if (cost) return cost;
  }
  return own?.basePriceCost ?? product?.basePriceCost ?? 0;
}

// What one product needs for the move. Returns null when it is already clean.
// A price already in productCosts is newer than the old field, so it wins.
export function planCostMove(product, variants, existing) {
  const legacyVariants = variants.filter(v => 'priceCost' in v);
  const hasLegacyBase = 'basePriceCost' in product;
  if (!hasLegacyBase && legacyVariants.length === 0) return null;

  const cost = {
    basePriceCost: existing?.basePriceCost ?? product.basePriceCost ?? 0,
    variants: { ...(existing?.variants || {}) },
  };
  legacyVariants.forEach(v => {
    if (cost.variants[v.id] === undefined) cost.variants[v.id] = v.priceCost || 0;
  });
  return { cost, cleanProduct: hasLegacyBase, cleanVariantIds: legacyVariants.map(v => v.id) };
}
