import { flat } from './codes';
import { getPrice } from './pricing';
import { newProduct } from './productSmart';
import { isSoldOut } from './shop';

// Stories for children come in collections (`/storySeries`): one price, one age
// range, sometimes one code. Each title is a normal product, so the stock, the
// caisse and the orders count it alone. It carries `story`:
//   { series: id of its collection, n: its number, title, from, to }
// `from` and `to` are there only when its age is not the one of the collection.
// A pack is one of each title: opening it changes nothing in the stock.

export const LANGS = ['Arabe', 'Français', 'Anglais'];
export const AGES = [['3-5', 'On lui lit', 3, 5], ['6-8', 'Il commence', 6, 8], ['9-12', 'Il lit seul', 9, 12]];
export const isKidsShelf = c => !!c && /enfant/.test(flat(c.name)) && /histoire|conte|roman/.test(flat(c.name));
export const kidsShelf = categories => {
  const sub = categories.find(c => c.parentId && isKidsShelf(c));
  return sub ? { categoryId: sub.parentId, subcategoryId: sub.id } : null;
};

export const agesOf = (title, series) => (title?.from ? [title.from, title.to || 0] : [series?.from || 0, series?.to || 0]);
export const ageText = ([from, to]) => (!from ? '' : to > from ? `${from}-${to} ans` : `Dès ${from} ans`);
export const langAge = (series, ages) => [series.language, ageText(ages).replace('Dès', 'dès')].filter(Boolean).join(', ');
export function inAge([from, to], key) {
  const g = AGES.find(a => a[0] === key);
  return !g || (!!from && from <= g[3] && (to || 99) >= g[2]);
}

// The titles of a collection, in the order of the publisher.
export const titlesOf = (series, products) => products.filter(p => p.story?.series === series.id)
  .map(p => ({ p, n: p.story.n || 0, title: p.story.title || p.name, about: p.description || '', ages: agesOf(p.story, series), out: isSoldOut(p) }))
  .sort((a, b) => (a.n || 999) - (b.n || 999) || a.title.localeCompare(b.title, 'fr', { numeric: true }));

const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
// What the site shows of a collection. `ages` covers those of its titles.
export function readSeries(series, products) {
  const titles = titlesOf(series, products).filter(t => t.p.isVisible !== false);
  const prices = titles.map(t => getPrice(t.p).price).filter(x => x > 0);
  const known = titles.map(t => t.ages).filter(a => a[0]);
  const open = known.some(a => !a[1]);
  return {
    s: series, titles, left: titles.filter(t => !t.out).length,
    price: prices.length ? Math.min(...prices) : 0, varies: new Set(prices).size > 1,
    ages: known.length ? [Math.min(...known.map(a => a[0])), open ? 0 : Math.max(...known.map(a => a[1]))] : agesOf(null, series),
    pack: packOf(series, titles),
  };
}

// One of each title at a lower price. Null when there is none to sell.
export function packOf(series, titles) {
  const total = cents(titles.reduce((s, t) => s + getPrice(t.p).price, 0));
  if (!(series.packPrice > 0) || titles.length < 2 || titles.some(t => !(getPrice(t.p).price > 0))) return null;
  // The full name: two collections can hold the same story.
  return {
    price: series.packPrice, total, saved: cents(Math.max(0, total - series.packPrice)), count: titles.length,
    stock: Math.max(0, Math.min(...titles.map(t => t.p.totalStock ?? 0))),
    components: titles.map(t => ({ productId: t.p.id, quantity: 1, unitPrice: getPrice(t.p).price, name: t.p.name })),
  };
}
export const packName = series => `Pack complet : ${series.name}`;

const norm = c => String(c ?? '').trim().toLowerCase();
export const findSeries = (list, code) => (norm(code) ? list.find(s => (s.codes || []).some(c => norm(c) === norm(code))) : null) || null;
export const searchSeries = (list, q) => { const words = flat(q).split(/\s+/).filter(Boolean); return words.length ? list.filter(s => words.every(w => flat(`${s.name} ${s.publisher || ''} ${(s.codes || []).join(' ')}`).includes(w))) : []; };

// A pasted list, one title per line: "2 سندريلا | what it says | 6-9". Only the title is needed.
const western = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
export function parseTitles(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map((line, i) => {
    const parts = line.split('|').map(x => x.trim());
    const m = western(parts[0]).match(/^(\d{1,3})\s*[.):–-]?\s+(?=\S)/) || western(parts[0]).match(/^(\d{1,3})[.):–-]\s*(?=\S)/);
    const age = parts.slice(1).map(x => western(x).match(/^(\d{1,2})(?:\s*(?:-|à)\s*(\d{1,2}))?(?:\s*ans)?$/)).find(Boolean);
    return {
      key: `${i}`, n: m ? Number(m[1]) : i + 1, title: (m ? parts[0].slice(m[0].length) : parts[0]).trim(),
      about: parts.slice(1).find(x => x && !/^[\d٠-٩]/.test(x)) || '', from: age ? Number(age[1]) : 0, to: age?.[2] ? Number(age[2]) : 0,
    };
  }).filter(t => t.title);
}

export const titleName = (title, series) => `${title} - ${series.name}`;
export function titleProduct(t, series, shelf) {
  return {
    ...newProduct({ name: titleName(t.title, series), price: series.price, quantity: t.qty, isVisible: true, ...shelf }),
    description: t.about, lowStockThreshold: 0, isBook: true,
    bookInfo: { author: '', publisher: series.publisher || '', language: series.language, genres: [], pages: '', isbn: '' },
    story: { series: series.id, n: t.n, title: t.title, ...(t.from && { from: t.from, to: t.to || 0 }) },
  };
}
