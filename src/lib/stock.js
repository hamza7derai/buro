// Status-only stock display for the storefront — never expose exact counts to customers.
export function getStockState(stock, lowStockThreshold = 3) {
  if (stock <= 0) return 'out';
  if (stock <= lowStockThreshold) return 'low';
  return 'ok';
}

export const STOCK_LABELS = {
  ok: 'En stock',
  low: 'Stock faible',
  out: 'Rupture de stock',
};

export const STOCK_DOT_CLASS = {
  ok: 'bg-success',
  low: 'bg-warn',
  out: 'bg-danger',
};

export const STOCK_TEXT_CLASS = {
  ok: 'text-success',
  low: 'text-warn',
  out: 'text-danger',
};

// A product nobody has counted yet: its number is only an old guess.
export function isCounted(product) {
  return !!product?.countedAt;
}

// Colors sharing one code are counted as one total (stockByVariant === false):
// each of them is then available as long as the total is.
export function variantStock(product, variant) {
  return product?.stockByVariant === false ? (product.totalStock ?? 0) : (variant?.stock ?? 0);
}

// How the back office shows a quantity.
export function stockLevel(product) {
  const n = product.totalStock ?? 0;
  if (!isCounted(product)) return { key: 'unknown', label: 'à compter', color: '#52617A' };
  if (n < 0) return { key: 'error', label: 'à vérifier', color: '#B3261E' };
  if (n === 0) return { key: 'out', label: 'épuisé', color: '#B3261E' };
  if (n <= (product.lowStockThreshold ?? 3)) return { key: 'low', label: 'presque fini', color: '#A33B00' };
  return { key: 'ok', label: 'en stock', color: '#0D47A1' };
}
