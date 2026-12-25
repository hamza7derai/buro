// A product answers to its barcode, its short codes (cca5), the code of each
// box it is sold in, and the barcode of each variant.
const norm = c => String(c ?? '').trim().toLowerCase();

export function productCodes(p) {
  return [p.barcode, ...(p.codes || []), ...(p.bulkOffers || []).map(l => l.code)].map(norm).filter(Boolean);
}

export function findByCode(raw, products, variants) {
  const q = norm(raw);
  if (!q) return null;
  for (const product of products) {
    if (norm(product.barcode) === q || (product.codes || []).some(c => norm(c) === q)) return { product };
    const lot = product.bulkOffersEnabled !== false && (product.bulkOffers || []).find(l => norm(l.code) === q);
    if (lot) return { product, lot };
  }
  const variant = variants.find(v => norm(v.barcode) === q);
  const product = variant && products.find(p => p.id === variant.productId);
  return product ? { product, variant } : null;
}

const flat = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function searchProducts(query, products) {
  const words = flat(query).split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter(p => {
    const text = flat([p.name, p.brand, ...productCodes(p), ...(p.tags || [])].join(' '));
    return words.every(w => text.includes(w));
  });
}
