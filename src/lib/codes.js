// A product answers to its barcode, its short codes (cca5), the code of each
// box it is sold in, the one of each book inside (`pieces`), and the barcode of
// each variant.
const norm = c => String(c ?? '').trim().toLowerCase();

export function productCodes(p) {
  return [p.barcode, ...(p.codes || []), ...(p.bulkOffers || []).map(l => l.code), ...(p.pieces || []).map(x => x.code)].map(norm).filter(Boolean);
}

// Every article a code can mean, one answer per product.
function hitsOf(fits, products, variants) {
  const hits = [];
  for (const product of products) {
    if (fits(product.barcode) || (product.codes || []).some(fits)) { hits.push({ product }); continue; }
    const lot = product.bulkOffersEnabled !== false && (product.bulkOffers || []).find(l => fits(l.code));
    if (lot) { hits.push({ product, lot }); continue; }
    const piece = (product.pieces || []).findIndex(x => fits(x.code));
    if (piece >= 0) hits.push({ product, piece });
  }
  for (const variant of variants) {
    if (!fits(variant.barcode) || hits.some(h => h.product.id === variant.productId)) continue;
    const product = products.find(p => p.id === variant.productId);
    if (product) hits.push({ product, variant });
  }
  return hits;
}

export function allByCode(raw, products, variants) {
  const q = norm(raw);
  return q ? hitsOf(c => norm(c) === q, products, variants) : [];
}
export const findByCode = (raw, products, variants) => allByCode(raw, products, variants)[0] || null;

// The last digits of a barcode, typed by hand: 4 at least.
export function allByEnd(raw, products, variants) {
  const q = norm(raw);
  return /^\d{4,}$/.test(q) ? hitsOf(c => /^\d{8,}$/.test(norm(c)) && norm(c).endsWith(q), products, variants) : [];
}

// Compares names whatever the accents, and whatever way the same Arabic letter
// is written (الإسلامية / الاسلامية).
export const flat = s => String(s ?? '').toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064b-\u0652\u0640]/g, '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function searchProducts(query, products) {
  const words = flat(query).split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter(p => {
    const text = flat([p.name, p.brand, ...productCodes(p), ...(p.tags || [])].join(' '));
    return words.every(w => text.includes(w));
  });
}
