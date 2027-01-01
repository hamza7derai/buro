import { flat, productCodes } from './codes';
import { MANUEL_CLASSES } from './manuelLevels';
import { likeSeries } from './series';

// Everything the products page works out by itself. No Firebase here: plain
// functions, given the products already loaded.

const wordsOf = s => flat(s).replace(/\p{M}/gu, '').replace(/['’`]/g, ' ').replace(/(\d)\s*(?:pages?|p)(?![\p{L}\p{N}])/gu, '$1p').replace(/(\d)\s+(g|cm|mm|ml)(?![\p{L}\p{N}])/gu, '$1$2').replace(/[^\p{L}\p{N}+/.,]+/gu, ' ').split(' ').map(w => w.replace(/^[.,/]+|[.,/]+$/g, '')).filter(Boolean);
export const cents = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const toNumber = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const digits = v => v.replace(/[^\d.,]/g, '').slice(0, 9); // what a price field accepts
export const slugOf = name => name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

// ─── Class and subject written in a name ───
const P = MANUEL_CLASSES.Primaire;
const FRENCH = { cp: P[0], ce1: P[1], ce2: P[2], ce3: P[2], cm1: P[3], ce4: P[3], cm2: P[4], ce5: P[4], ce6: P[5], cm3: P[5] };
const ORDINAL = [['اول', 'اولي', 'واحد'], ['ثاني', 'ثانيه', 'تاني', 'تانيه'], ['ثالث', 'ثالثه', 'تالت'], ['رابع', 'رابعه'], ['خامس', 'خامسه'], ['سادس', 'سادسه']];
const bare = w => w.replace(/^(و|ب|ل)?ال/, '');
const ordinalOf = w => { const n = ORDINAL.findIndex(l => l.includes(bare(w))); return n < 0 ? 0 : n + 1; };
const levelOf = grade => Object.keys(MANUEL_CLASSES).find(l => MANUEL_CLASSES[l].includes(grade)) || '';

export function gradeIn(name) {
  const w = wordsOf(name);
  for (const x of w) {
    if (FRENCH[x]) return FRENCH[x];
    let m = x.match(/^([1-6])(?:ap|aep)$/); if (m) return P[m[1] - 1];
    m = x.match(/^([1-3])(?:ac|asc|apic)$/); if (m) return MANUEL_CLASSES['Collège'][m[1] - 1];
    m = x.match(/^([12])bac$/); if (m) return `${m[1]}BAC`;
    if (x === 'tc' || x === 'tcs' || x === 'tcl') return 'TC';
    if (['3/4', '4/5', '5/6'].includes(x)) return x;
  }
  const text = ` ${w.join(' ')} `;
  let m = text.match(/ ([1-6])\s?(?:e|eme|ere|er)? ?(?:annee )?(?:du )?(primaire|college|collegial|bac) /);
  if (m) return m[2] === 'primaire' ? P[m[1] - 1] : m[2] === 'bac' ? (m[1] < 3 ? `${m[1]}BAC` : '') : (m[1] < 4 ? MANUEL_CLASSES['Collège'][m[1] - 1] : '');
  // Arabic: the class word tells the level, the ordinal (or a digit) the year.
  const n = w.map(ordinalOf).find(Boolean) || Number(w.find(x => /^[1-6]$/.test(x))) || 0;
  const has = re => w.some(x => re.test(bare(x)));
  if (has(/^اعدادي/)) return n && n < 4 ? MANUEL_CLASSES['Collège'][n - 1] : '';
  if (has(/^(باك|بكالوريا|باكالوريا)/)) return n && n < 3 ? `${n}BAC` : '';
  if (has(/^(جذع|جدع)/)) return 'TC';
  if (has(/^ابتداي|^ابتدائي/)) return n ? P[n - 1] : '';
  return '';
}

const SUBJECTS = [
  ['Éducation islamique', ['islamique', 'اسلاميه']],
  ['Éducation artistique', ['artistique', 'plastiques', 'فنيه']],
  ['Informatique', ['informatique', 'معلوميات']],
  ['Philosophie', ['philosophie', 'فلسفه']],
  ['Histoire-Géo', ['histoire', 'geographie', 'اجتماعيات', 'تاريخ', 'جغرافيا']],
  ['SVT', ['svt', 'حياه والارض']],
  ['Physique', ['physique', 'chimie', 'فيزياء']],
  ['Sciences', ['sciences', 'science', 'scientifique', 'علوم', 'علمي']],
  ['Maths', ['maths', 'math', 'mathematiques', 'mathematique', 'transmath', 'رياضيات']],
  ['Anglais', ['anglais', 'english']],
  ['Espagnol', ['espagnol', 'espanol']],
  ['Français', ['francais', 'فرنسيه']],
  ['Arabe', ['arabe', 'عربيه']],
];
export function subjectIn(name) {
  const w = wordsOf(name);
  const all = [...w, ...w.map(bare)];
  const text = ` ${w.map(bare).join(' ')} `;
  return SUBJECTS.find(([, keys]) => keys.some(k => (k.includes(' ') ? text.includes(` ${k} `) : all.includes(k))))?.[0] || '';
}

// ─── Names that look alike ───
// Words that make two articles different however close the rest is: a number, a
// class, a size, a color.
const COLORS = ['bleu', 'bleue', 'rouge', 'vert', 'verte', 'noir', 'noire', 'jaune', 'rose', 'blanc', 'blanche', 'orange', 'violet', 'gris', 'grise', 'marron', 'doré', 'argent'];
const decides = w => /\d/.test(w) || /^(cp|tc|bis|livre|cahier|fichier|lecture|ecriture|activites|exercices|guide|corrige|gm|pm|mm|xl|xs|[abcshml]\+?)$/.test(w) || COLORS.includes(w) || !!ordinalOf(w);
const singular = w => (w.length > 3 ? w.replace(/[sx]$/, '') : w);
const EMPTY = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'l', 'd', 'et', 'a', 'au', 'en', 'pour', 'un', 'une', 'في', 'من', 'و']);
const nameKey = s => [...new Set(wordsOf(s))].filter(w => !EMPTY.has(w)).map(singular).sort().join(' ');

function likeness(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let same = 0;
  A.forEach(w => { if (B.has(w)) same += 1; });
  return (2 * same) / (A.size + B.size);
}
const mainWords = s => wordsOf(s).filter(w => !EMPTY.has(w)).map(singular);

export function similarNames(name, products, exceptId) {
  const mine = mainWords(name);
  if (mine.join('').length < 3) return [];
  const key = nameKey(name);
  return products.filter(p => p.id !== exceptId).map(p => {
    if (nameKey(p.name) === key) return { product: p, same: true, score: 2 };
    const his = mainWords(p.name);
    const differ = [...mine.filter(w => !his.includes(w)), ...his.filter(w => !mine.includes(w))];
    if (differ.some(decides)) return null;
    const score = likeness(mine, his);
    return score >= 0.8 ? { product: p, same: false, score } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 3);
}

// Products sharing a code, or the same name. `dupOk` = someone said they are
// really different articles.
export function duplicateGroups(products) {
  const groups = new Map();
  const put = (key, why, p) => { const g = groups.get(key) || { key, why, products: [] }; if (!g.products.includes(p)) g.products.push(p); groups.set(key, g); };
  products.forEach(p => {
    const k = nameKey(p.name);
    if (k) put(`n:${k}`, 'Même nom', p);
    new Set(productCodes(p)).forEach(c => put(`c:${c}`, `Même code ${c}`, p));
  });
  const seen = new Set();
  return [...groups.values()].filter(g => {
    if (g.products.length < 2 || g.products.every(p => p.dupOk?.includes(g.key))) return false;
    const ids = g.products.map(p => p.id).sort().join();
    if (seen.has(ids)) return false;
    seen.add(ids);
    return true;
  });
}

// ─── What a new product probably is ───
const gradeWord = w => !!FRENCH[w] || /^[1-6](ap|aep|ac|asc|apic|bac)$/.test(w) || !!ordinalOf(w) || /^(ال)?(سنه|ابتدا|اعدادي|مستوي|تعليم)/.test(w);
const seriesWords = s => mainWords(s).filter(w => !gradeWord(w) && !/^\d+$/.test(w));

// The closest product of the shop, whatever its class: it tells the shelf and
// the publisher. Rare words count more than "cahier" or "livre".
function closest(name, products, exceptId) {
  const mine = new Set(seriesWords(name));
  if (!mine.size) return [];
  const count = new Map();
  const list = products.filter(p => p.id !== exceptId).map(p => ({ p, w: new Set(seriesWords(p.name)) }));
  list.forEach(({ w }) => w.forEach(x => count.set(x, (count.get(x) || 0) + 1)));
  const weight = x => Math.log(1 + products.length / (count.get(x) || 0.5));
  const total = [...mine].reduce((s, x) => s + weight(x), 0);
  const first = seriesWords(name)[0];
  return list.map(({ p, w }) => {
    let got = 0;
    mine.forEach(x => { if (w.has(x)) got += weight(x); });
    if (!got) return null;
    const his = [...w].reduce((s, x) => s + weight(x), 0);
    // The first word names the thing: "Cahier ... bleu" is a cahier, not a blue pen.
    return { p, score: (2 * got) / (total + his) + (seriesWords(p.name)[0] === first ? 0.15 : 0) };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 8);
}

const numberIn = s => { const m = wordsOf(s).filter(w => /^\d$/.test(w)); return m.length === 1 ? Number(m[0]) : 0; };

export function guessProduct(name, products, exceptId) {
  if (wordsOf(name).join('').length < 3) return null;
  const near = closest(name, products, exceptId);
  const best = near[0]?.score >= 0.45 ? near[0] : null;
  const shelved = near.find(x => x.score >= 0.45 && (x.p.isManuel || x.p.categoryPath?.length || x.p.categoryId));
  let grade = gradeIn(name);
  const subject = subjectIn(name);
  const like = best?.p.isManuel ? best.p : near.find(x => x.score >= 0.6 && x.p.isManuel)?.p;
  const manuel = shelved ? !!shelved.p.isManuel || (!!grade && !!subject) : !!grade && !!subject;
  if (!manuel) {
    if (!shelved) return null;
    // The shelf most of its look-alikes are on, not only the first one.
    const votes = new Map();
    near.filter(x => x.score >= 0.45 && !x.p.isManuel && x.p.categoryPath?.length).forEach(x => { const k = x.p.categoryPath.join('/'); votes.set(k, (votes.get(k) || 0) + x.score); });
    const top = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
    const p = near.find(x => top && x.p.categoryPath?.join('/') === top)?.p || shelved.p;
    return { manuel: false, categoryId: p.categoryPath?.[0] || p.categoryId || '', subcategoryId: p.categoryPath?.[1] || '', typeId: p.categoryPath?.[2] || '', brand: '', from: p.name };
  }
  // "English 3" next to "English 1" (1AC) and "English 2" (2AC): one class higher.
  // Two of them are needed: "Cahier 1" and "Cahier 2" can be for the same class.
  const n = !grade && numberIn(name);
  if (n) {
    const twins = near.filter(x => x.p.isManuel && x.score >= 0.8 && numberIn(x.p.name)).map(({ p }) => {
      const list = MANUEL_CLASSES[p.manuelInfo?.level] || [];
      return { list, at: list.indexOf(p.manuelInfo?.grade) - numberIn(p.name), n: numberIn(p.name) };
    }).filter(t => t.list.length && t.at + t.n >= 0);
    const [one] = twins;
    if (one && twins.some(t => t.n !== one.n) && twins.every(t => t.list === one.list && t.at === one.at)) grade = one.list[one.at + n] || '';
  }
  const series = likeSeries(name, products, exceptId);
  const info = { ...like?.manuelInfo, ...(series?.edition && { edition: series.edition }), ...(series?.subject && { subject: series.subject }) };
  return {
    manuel: true, level: levelOf(grade) || (grade ? '' : info.level || ''), grade,
    subject: subject || info.subject || '', edition: info.edition || '', year: '', brand: like?.brand || '', from: like?.name || '',
  };
}

// ─── A whole series ───
const AR_YEARS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
export function seriesOf(base, level, products, books = null) {
  const arabic = /[\u0600-\u06ff]/.test(base);
  const known = books ? [] : products.filter(p => p.isManuel && seriesWords(p.name).sort().join(' ') === seriesWords(base).sort().join(' '));
  return (MANUEL_CLASSES[level] || []).map((grade, i) => {
    const short = grade.split(' / ')[0];
    const name = arabic && level === 'Primaire' ? `${base.trim()} ${AR_YEARS[i]} ابتدائي`
      : arabic && level === 'Collège' ? `${base.trim()} ${AR_YEARS[i]} إعدادي` : `${base.trim()} ${short}`;
    return { grade, name, exists: books?.find(b => b.grade === grade)?.p || known.find(p => (p.manuelInfo?.grade || gradeIn(p.name)) === grade) || null };
  });
}

// ─── What is missing ───
export const isUnpriced = (p, variants = []) => (p.hasVariants && variants.length ? variants.every(v => !(v.priceSell > 0)) : !(p.basePriceSell > 0));
export const hasNoCode = (p, variants = []) => !productCodes(p).length && !variants.some(v => v.barcode);
export const hasNoShelf = p => !p.isManuel && !p.categoryId && !p.categoryPath?.length && !p.famille;
export const isSoldAtLoss = (p, cost) => cost > 0 && p.basePriceSell > 0 && p.basePriceSell < cost;

// ─── Prices ───
export function changePrice(price, { mode, value, round }) {
  if (!(price > 0) && mode !== 'set') return price || 0;
  const raw = mode === 'set' ? value : mode === 'percent' ? price * (1 + value / 100) : price + value;
  const step = Number(round) || 0;
  return Math.max(0, cents(step ? Math.round(cents(raw) / step) * step : raw));
}

// A product with colors is sold at the price of each color, so they change too.
export function pricePlan(product, variants, fn) {
  // The price of a pack that follows its articles is never typed.
  if (product.insidePrices) return { product, before: product.basePriceSell, after: product.basePriceSell, colors: [] };
  const colors = product.hasVariants ? variants.map(v => ({ id: v.id, label: v.label, before: v.priceSell || 0, after: fn(v.priceSell || 0) })) : [];
  return { product, before: product.basePriceSell || 0, after: fn(product.basePriceSell || 0), colors };
}
export const planChanges = plan => cents(plan.before) !== cents(plan.after) || plan.colors.some(c => cents(c.before) !== cents(c.after));

// ─── The document of a product made with the short form ───
export function newProduct({ name, code = '', short = '', price, quantity = null, image = '', manuel, categoryId = '', subcategoryId = '', typeId = '', level = '', grade = '', subject = '', edition = '', year = '', brand = '', tags = [], isVisible = true }) {
  const long = /^\d{8,}$/.test(code.trim());
  return {
    name: name.trim(), slug: slugOf(name), barcode: long ? code.trim() : '', codes: [!long && code.trim(), short.trim()].filter(Boolean), sku: '',
    description: '', shortDescription: '', mainImage: image, gallery: [], tags, brand: brand.trim(), bookInfo: null, isBook: false,
    ...shelf({ manuel, categoryId, subcategoryId, typeId, level, grade, subject, edition, year }), isPack: false,
    basePriceSell: price || 0, basePriceWholesale: 0, tvaRate: 0, promo: { enabled: false, promoPrice: 0, startDate: null, endDate: null },
    variantPricingEnabled: false, hasVariants: false, variantTypes: [], variantOptions: {}, variantOptionColors: {},
    totalStock: quantity || 0, lowStockThreshold: 3, bulkOffersEnabled: false, bulkOffers: [],
    status: 'active', isVisible, isFeatured: false, badge: null, relatedProductIds: [], setParts: [], madeOf: [], priceFollows: false, pieces: [], frequentlyBoughtWith: [],
  };
}

export function shelf({ manuel, categoryId, subcategoryId, typeId, level, grade, subject, edition, year = '' }) {
  return manuel ? {
    type: 'manuel', isManuel: true, categoryId: null, categoryPath: ['Manuels scolaires'], subcategory: '', famille: 'Manuels scolaires',
    manuelInfo: { level: level || '', grade: grade || '', subject: subject || '', edition: edition || '', year: year || '' },
  } : {
    type: 'standard', isManuel: false, categoryId: categoryId || null, categoryPath: [categoryId, subcategoryId, subcategoryId && typeId].filter(Boolean), subcategory: subcategoryId || '', famille: '', manuelInfo: null,
  };
}
