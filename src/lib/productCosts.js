// Buy prices are stored in /productCosts/{productId} (admin only), never on the
// public product: { basePriceCost, variants: { [variantId]: priceCost } }.
// Products saved before the move may still carry the old fields, so both
// readers fall back to them until the move on /admin/sauvegarde has run.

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
