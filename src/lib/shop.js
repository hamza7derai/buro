import { flat } from './codes';
import { getPrice } from './pricing';

// Where products stand in the shop. A product carries its whole path:
// categoryPath = [category, subcategory, type]. Each entry is normally the id of
// a category; old products can still hold its name.
const is = (value, cat) => !!value && (value === cat.id || value === cat.name);
export const pathOf = p => (p.isManuel ? [] : [p.categoryPath?.[0] || p.categoryId || '', p.categoryPath?.[1] || p.subcategory || '', p.categoryPath?.[2] || '']);

// The categories a client sees: visible, with at least one product.
export function shopTree(categories, products) {
  const shown = products.filter(p => p.isVisible !== false && !p.isManuel).map(p => ({ p, path: pathOf(p) }));
  const level = (parentId, depth, list) => categories
    .filter(c => (c.parentId || null) === parentId && c.isVisible !== false)
    .map(c => {
      const mine = list.filter(x => is(x.path[depth], c));
      return { ...c, products: mine.map(x => x.p), count: mine.length, children: depth < 2 && mine.length ? level(c.id, depth + 1, mine) : [] };
    })
    .filter(c => c.count > 0);
  return level(null, 0, shown);
}

// ?sub= and ?type= hold a slug; older links hold a name.
export const findIn = (list, key) => (key ? list.find(c => c.slug === key || c.id === key || c.name === key) : null) || null;
export const linkTo = (cat, sub, type) => {
  if (sub && !type && (sub.slug === 'coran' || flat(sub.name).trim() === 'coran')) return '/coran';
  if (sub && !type && /^romans?\b(?!.*(scolaire|ecole))/.test(flat(sub.name).trim())) return '/romans';
  if (sub && !type && /^(histoires?|contes?)\b.*enfant/.test(flat(sub.name).trim())) return '/histoires';
  if (sub && !type && /\b(revisions?|examens?|parascolaires?|soutien)\b/.test(flat(sub.name))) return '/examens';
  const q = new URLSearchParams();
  if (sub) q.set('sub', sub.slug || sub.id);
  if (sub && type) q.set('type', type.slug || type.id);
  return `/categories/${cat.slug || cat.id}${q.size ? `?${q}` : ''}`;
};

// "Cahier 96p A4 Grands Carreaux" → "Cahier 96 pages" + A4 + Grands carreaux:
// what makes two look-alikes different is read at a glance.
const FORMAT = /(^|[\s(,-])(A[2-6])(?=$|[\s),-]|[a-zà-ÿ])/i;
const RULING = /(petits?|grands?)\s+carreaux\b/i; // also glued: "A5grands carreaux"
export function readName(p) {
  const name = p.name || '';
  if (p.isManuel || p.isBook) return { title: name, format: '', ruling: '' };
  const format = name.match(FORMAT)?.[2].toUpperCase() || '';
  const ruling = name.match(RULING)?.[1] || '';
  let title = name;
  if (format) title = title.replace(FORMAT, '$1 ');
  if (ruling) title = title.replace(RULING, ' ');
  title = title.replace(/(\d)\s?p(?:ages?)?(?=$|[\s,)])/gi, '$1 pages').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([,)])/g, '$1').replace(/[\s,–-]+$/, '').trim();
  return { title: title || name, format, ruling: ruling ? (/^p/i.test(ruling) ? 'Petits carreaux' : 'Grands carreaux') : '' };
}

export const isSoldOut = p => (p.totalStock ?? 0) <= 0;
export const hasPrice = p => getPrice(p).price > 0 || p.variantMinPrice > 0;
const priceOf = p => (p.hasVariants && p.variantMinPrice > 0 ? p.variantMinPrice : getPrice(p).price);
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'fr', { numeric: true, sensitivity: 'base' });

// What can be bought comes first, whatever the order asked.
export function sortForShop(list, sort = '') {
  const order = {
    asc: (a, b) => priceOf(a) - priceOf(b),
    desc: (a, b) => priceOf(b) - priceOf(a),
    new: (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0),
    given: () => 0,
  }[sort] || byName;
  return [...list].sort((a, b) => isSoldOut(a) - isSoldOut(b) || order(a, b));
}

// Search of the site. Every word must be found, in the name, the brand, a tag, a
// code, or the name of the category. Names that start with the words come first.
const singular = w => (w.length > 3 ? w.replace(/[sx]$/, '') : w);
export function searchShop(query, products, nameOf) {
  const words = flat(query).split(/\s+/).filter(Boolean).map(singular);
  if (!words.length) return [];
  return products.filter(p => p.isVisible !== false).map(p => {
    const name = flat(p.name);
    const info = p.manuelInfo || {};
    const rest = flat([p.brand, ...(p.tags || []), info.grade, info.subject, info.edition, p.bookInfo?.author, p.bookInfo?.publisher, p.isManuel ? 'manuel' : '', ...pathOf(p).map(nameOf)].join(' '));
    const codes = [p.barcode, ...(p.codes || [])].map(flat);
    let score = 0;
    for (const w of words) {
      if (name.startsWith(w)) score += 4;
      else if (name.includes(` ${w}`)) score += 3;
      else if (name.includes(w)) score += 2;
      else if (rest.includes(w)) score += 1;
      else if (w.length > 3 && codes.some(c => c.startsWith(w))) score += 1;
      else return null;
    }
    return { p, score };
  }).filter(Boolean).sort((a, b) => isSoldOut(a.p) - isSoldOut(b.p) || b.score - a.score || byName(a.p, b.p)).map(x => x.p);
}

// The boxes of a product that can be filled with what is left (`stock`: of one color).
export const boxesOf = (p, stock = p.totalStock ?? 0) => (p.bulkOffersEnabled === false ? [] : (p.bulkOffers || []).filter(l => l.price > 0 && l.quantity > 1 && l.quantity <= stock));
export const boxName = l => l.name || `Lot de ${l.quantity}`;
