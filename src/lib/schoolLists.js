import { getPrice } from './pricing';
import { flat, searchProducts } from './codes';
import { hasPrice, isSoldOut, pathOf, readName } from './shop';
import { MANUEL_CLASSES } from './manuelLevels';

export const GRADES = Object.values(MANUEL_CLASSES).flat();
export const levelOf = grade => Object.keys(MANUEL_CLASSES).find(l => MANUEL_CLASSES[l].includes(grade)) || '';
export const shortGrade = grade => String(grade || '').split(' / ')[0];
export const gradeOrder = grade => { const i = GRADES.indexOf(grade); return i < 0 ? 99 : i; };

// School year being prepared: from March, the lists are for next September.
export function currentSchoolYear(now = new Date()) {
  const y = now.getFullYear() - (now.getMonth() < 2 ? 1 : 0);
  return `${y}-${y + 1}`;
}

const wordsOf = s => flat(s).replace(/[^\p{L}\p{N}+]+/gu, ' ').split(' ').filter(Boolean);
const ORDINALS = ['الاول', 'الاولي', 'الثاني', 'الثانيه', 'التاني', 'الثالث', 'الثالثه', 'الرابع', 'الرابعه', 'الخامس', 'الخامسه', 'السادس', 'السادسه'];
const decides = w => /\d/.test(w) || /^(cp|ce\d?|cm\d?|kg)$/.test(w) || ORDINALS.includes(w);

// Finds the product of a list line. `sure` only when the name is the same: a
// manuel of the wrong class or edition must never be taken silently.
export function matchProduct(text, products) {
  const wanted = wordsOf(text);
  if (!wanted.length) return null;
  const key = wanted.join(' ');
  const same = products.filter(p => wordsOf(p.name).join(' ') === key);
  if (same.length) return { product: same[0], sure: same.length === 1 };
  let best = null;
  products.forEach(p => {
    const has = new Set(wordsOf(p.name));
    if (wanted.some(w => decides(w) && !has.has(w))) return;
    const found = wanted.filter(w => has.has(w)).length / wanted.length;
    const score = found - 0.02 * Math.max(0, has.size - wanted.length);
    if (found >= 0.75 && (!best || score > best.score)) best = { product: p, score };
  });
  return best && { product: best.product, sure: false };
}

// Best guesses first, for the search box of one line.
export function suggest(text, products) {
  const wanted = wordsOf(text).filter(w => w.length > 2 || decides(w));
  const found = products.map(p => {
    const has = new Set(wordsOf(p.name));
    return [p, wanted.filter(w => has.has(w)).length];
  }).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return found.slice(0, 12).map(([p]) => p);
}
export const findProducts = (q, products) => searchProducts(q, products).slice(0, 30);

export function itemOf(product, line = {}) {
  return {
    productId: product.id, variantId: null, name: product.name, variantLabel: '',
    image: product.mainImage || '', barcode: product.barcode || '',
    category: product.famille || product.categoryPath?.[0] || '',
    unitPrice: getPrice(product).price, isRequired: true, isRemovable: false,
    ...line,
  };
}

// Puts the lines of a school's list into a pack. What the pack already holds is
// kept as it is; only missing lines are added.
export function mergeLines(items, lines, products) {
  const out = items.map(i => ({ ...i }));
  lines.forEach(line => {
    const hit = matchProduct(line.find || line.text, products);
    const there = hit && out.find(i => i.productId === hit.product.id && !i.listText);
    if (there) { there.listText = line.text; return; }
    if (out.some(i => i.listText === line.text)) return;
    const base = { quantity: line.quantity || 1, listText: line.text, added: items.length > 0 };
    out.push(hit
      ? itemOf(hit.product, { ...base, check: !hit.sure })
      : { productId: null, variantId: null, name: '', variantLabel: '', image: '', barcode: '', category: '', unitPrice: 0, isRequired: true, isRemovable: false, ...base });
  });
  return out;
}

// Prices are always the ones of today, never those of the day the pack was made.
export function withPrices(items, products, variants = []) {
  return items.map(i => {
    const p = i.productId && products.find(x => x.id === i.productId);
    const v = i.variantId && variants.find(x => x.id === i.variantId);
    const price = p && (!i.variantId || v) ? getPrice(p, v?.priceSell ? v : null).price : 0;
    return price && price !== i.unitPrice ? { ...i, unitPrice: price } : i;
  });
}

export function packTotals(items, pack = {}) {
  const totalItemsPrice = Math.round(items.reduce((s, i) => s + (i.quantity || 0) * (i.unitPrice || 0), 0) * 100) / 100;
  const value = Number(pack.discountValue) || 0;
  const packPrice = pack.discountType && pack.discountType !== 'percent' && value ? value : Math.round(totalItemsPrice * (1 - value / 100) * 100) / 100;
  return { itemsCount: items.length, totalItemsPrice, packPrice };
}

// The discount in %, also for old packs with a price typed by hand.
export const discountOf = pack => (pack.totalItemsPrice > 0 && pack.packPrice < pack.totalItemsPrice ? Math.round((1 - pack.packPrice / pack.totalItemsPrice) * 1000) / 10 : 0);

export function packNames(grade, schoolName, id) {
  const name = `Pack ${shortGrade(grade)} - ${schoolName}`;
  const slug = /^[\p{Script=Latin}\d\s'.-]+$/u.test(schoolName)
    ? name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    : id;
  return { name, slug };
}

// ─── On the site ───
// Books can't be left out of a list, supplies can: that is the rule until someone
// chooses for one article (`lock`). Before, everything was locked by default, so
// only an old "optionnel" says something.
export function isLocked(item, product) {
  if (item.lock === true || item.lock === false) return item.lock;
  return item.isRemovable !== true && (product ? !!product.isManuel : item.category === 'Manuels scolaires');
}

const KID = { fille: ['fille', 'filles'], garcon: ['garcon', 'garcons'] };
const taggedFor = (p, kid) => (p.tags || []).some(t => KID[kid]?.includes(flat(t).trim()));
export const suits = (p, kid) => (!kid ? 0 : taggedFor(p, kid) ? 1 : taggedFor(p, kid === 'fille' ? 'garcon' : 'fille') ? -1 : 0);

const pagesIn = name => flat(name).match(/(\d+)\s?p(?:ages?)?(?![a-z])/)?.[1] || '';
// The first word names the thing: a "Crayon" is not a "Boîte de crayons" nor a
// "Stylo", even on the same shelf. Sizes must be the same too (règle 20 cm, 12
// couleurs), but not the weight of the paper.
const thing = name => (flat(name).match(/[\p{L}]+/u)?.[0] || '').replace(/[sx]$/, '');
const sizes = name => (flat(name).replace(/\d+\s?(g|gr|grs|grammes)(?![a-z])/g, ' ').match(/\d+/g) || []).sort().join();
// What a parent can take in place of an article: the same thing on the same shelf
// (a third level, when the product has one, says what the thing is, not its name),
// and for a cahier the same pages, format and ruling, as the school asked.
export function swapOptions(product, products, kid = '') {
  if (!product || product.isManuel || product.isBook) return [];
  const path = pathOf(product).filter(Boolean);
  if (path.length < 2) return [];
  const me = readName(product);
  return products.filter(p => p.id !== product.id && !p.isManuel && !p.hasVariants && p.isVisible !== false && hasPrice(p) && !isSoldOut(p)
    && !p.isBook && pathOf(p).filter(Boolean).join() === path.join() && (path.length > 2 || thing(p.name) === thing(product.name))
    && (pagesIn(product.name) ? pagesIn(p.name) === pagesIn(product.name) : sizes(p.name) === sizes(product.name))
    && (r => r.format === me.format && r.ruling === me.ruling)(readName(p)))
    .sort((a, b) => suits(b, kid) - suits(a, kid) || getPrice(a).price - getPrice(b).price).slice(0, 20);
}

// The bags offered at the end of a list.
export function bagOffers(pack, products, kid = '') {
  const chosen = (pack.upsellProductIds || []).map(id => products.find(p => p.id === id)).filter(Boolean);
  const list = chosen.length ? chosen : products.filter(p => !p.isManuel && /(^|\s)(sac|cartable)s?(\s|$)/.test(flat(p.name)) && !/poubelle|plastique|cadeau|courses/.test(flat(p.name)));
  const off = p => (getPrice(p).oldPrice ? 1 : 0);
  return list.filter(p => p.isVisible !== false && hasPrice(p) && !isSoldOut(p)).sort((a, b) => suits(b, kid) - suits(a, kid) || off(b) - off(a) || (b.totalSold || 0) - (a.totalSold || 0));
}
