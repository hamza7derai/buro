import { flat } from './codes';
import { MANUEL_CLASSES } from './manuelLevels';
import { gradeIn, subjectIn } from './productSmart';

// A series = the same book for several classes ("Le trésor des mots" CP, CE1...).
// Nothing has to be filled in: the name says it. `product.series` is only there
// when someone corrected it ('-' = in no series).

const GRADE = /(^|[\s(–:-])(?:[1-6]\s?(?:e|eme|ème|ere|ère|er)?\s?ann[ée]e(?:\s(?:du\s)?(?:primaire|coll[èe]ge|bac))?|c[pem][1-6]?|cp|[1-6]\s?(?:ap|aep|apic|asc|ac|e|eme|ème|ère|er)|[12]\s?(?:ere|ère|er|e|eme|ème)?\s?bac|tcs?|tcl)(?=$|[\s),.:–-])/giu;
const LEVEL = /(^|[\s(–:-])(?:niveau|level|tome|volume|grade|stage)\s*\d+(?=$|[\s),.:–-])/giu;
const NUMBER = /(^|\s)[1-9](?=$|[\s),.:–+-])/g;
const AR = /(^|\s)(?:السنة|المستوى|للسنة|لمستوى)?\s*(?:ال)?(?:[أا]ول[ىي]?|[تث]اني[ةه]?|[تث]الث[ةه]?|رابع[ةه]?|خامس[ةه]?|سادس[ةه]?)(?:\s+من)?(?:\s+(?:ال)?(?:تعليم\s+)?(?:ال)?(?:[إا]بتدائي[ةه]?|[إا]عدادي[ةه]?|ثانوي[ةه]?|باكالوريا|بكالوريا|باك))*(?=$|\s)/gu;
const AR_LEVEL = /(^|\s)(?:ال)?(?:[إا]بتدائي[ةه]?|[إا]عدادي[ةه]?)(?=$|\s)/gu;
// "Document Sigma SVT" and "Sigma cahier documents SVT".
const DOCS = /(^|\s)(?:cahiers?\s+(?:de\s+)?)?documents?(?=$|\s)/giu;
// What the book is inside its series: "Cahier d'exercices", "Student Book", "Pack".
const PART = /(^|[\s–:+(-])(?:pack|fichier|cahiers? d|livre d|manuel d(?:e l)?|livret|student|pupil|workbook|activity|sb|wb|guide)(?=$|[\s'’)]).*$/iu;
const EMPTY = /^(?:mon|ma|mes|le|la|les|l|un|une|petit|petite|nouveau|nouvelle|the|my|كتابي|كتاب)$/;
const tidy = s => s.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,:;.+–-]+|[\s,:;+–(-]+$/g, '').trim();

// Also used on a name typed by hand: it never holds an Arabic class.
export const cleanSeries = name => tidy([AR, AR_LEVEL, DOCS].reduce((s, re) => s.replace(re, '$1 '), ` ${name || ''} `)) || tidy(name || '');
export function seriesName(name) {
  let s = ` ${cleanSeries(name)} `;
  [GRADE, LEVEL].forEach(re => { s = s.replace(re, '$1 '); });
  s = tidy(s.replace(NUMBER, '$1'));
  const cut = tidy(s.replace(PART, ''));
  return cut && !EMPTY.test(flat(cut)) ? cut : s;
}
export const keyOf = s => flat(s).replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(w => (w.length > 3 ? w.replace(/s$/, '') : w)).join(' ');
export const seriesOfProduct = p => (p.series === '-' ? '' : p.series ? cleanSeries(p.series) : seriesName(p.name));
// Two subjects under one title are two series: "المنير, Maths" and "المنير, Arabe".
export const withSubject = (name, subject) => (subject ? `${name}, ${subject}` : name);

// "SMLS" and "Editions SMLS", "DAR ALOUMA" and "Dar Al-Oumma" are the same house.
export const publisherKey = s => (keyOf(s).split(' ').filter(w => !/^(edition|editeur|editor|publishing|publisher|maison|ed|sarl)$/.test(w)).join(' ') || keyOf(s))
  .replace(/(^| )el(?= |\p{L})/gu, '$1al').replace(/ /g, '').replace(/(\p{L})\1+/gu, '$1');

// "دار الأمة" and "Dar Al Ouma": the consonants say it, whatever the script.
const arabic = s => /[\u0600-\u06ff]/.test(s || '');
const LETTERS = { ب: 'b', ت: 't', ث: 't', ج: 'j', ح: '', خ: 'k', د: 'd', ذ: 'd', ر: 'r', ز: 'z', س: 's', ش: 's', ص: 's', ض: 'd', ط: 't', ظ: 'd', غ: 'g', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n' };
const bones = s => flat(s).split(/[^\p{L}\p{N}]+/u).filter(w => !/^[ae]l$/.test(w)).map(w => (arabic(w)
  ? [...w.replace(/^ال/, '')].map(c => LETTERS[c] || '').join('')
  : w.replace(/^(?:al|el)(?=..)/, '').replace(/^a([rsdtnz])\1/, '$1').replace(/[ckgstd]h/g, x => (x === 'ch' || x === 'sh' ? 's' : x[0])).replace(/q/g, 'k').replace(/(.)\1+/g, '$1').replace(/[aeiouyhw]/g, ''))).join('');
export const sameHouse = (a, b) => publisherKey(a) === publisherKey(b) || (arabic(a) !== arabic(b) && bones(a).length > 2 && bones(a) === bones(b));
export const publisherOf = p => (p.isManuel ? p.manuelInfo?.edition : p.bookInfo?.publisher) || '';
const most = values => { const n = new Map(); values.filter(Boolean).forEach(v => n.set(v, (n.get(v) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] || ''; };

const plain = g => flat(g).replace(/\s+/g, '');
export function placeOf(p) {
  const { level = '', grade = '' } = p.manuelInfo || {};
  const parts = grade.split('/').map(plain).filter(Boolean);
  for (const [l, list] of Object.entries(MANUEL_CLASSES)) { const g = parts.length && list.find(c => c.split('/').some(x => parts.includes(plain(x)))); if (g) return { level: l, grade: g }; }
  const read = gradeIn(p.name);
  return { level: level || Object.keys(MANUEL_CLASSES).find(l => MANUEL_CLASSES[l].includes(read)) || '', grade: read || grade };
}

// Every series of the shop. `missing`: classes between the first and the last it has.
export function allSeries(products) {
  const groups = new Map();
  const title = new Map(); // the ones told apart by their subject
  products.filter(p => p.isManuel).forEach(p => {
    const name = seriesOfProduct(p);
    const key = name && keyOf(name);
    if (key) groups.set(key, [...(groups.get(key) || []), p]);
  });
  // "Arc-en-ciel Lecture" goes with "Arc-en-ciel".
  [...groups.keys()].forEach(key => {
    const base = key.replace(/ (?:lecture|ecriture|exercice|grammaire|manuel|cahier)$/, '');
    if (base !== key && groups.has(base) && !groups.get(key).some(p => p.series)) { groups.set(base, [...groups.get(base), ...groups.get(key)]); groups.delete(key); }
  });
  [...groups].forEach(([key, list]) => {
    const free = list.filter(p => !p.series);
    const main = most(free.map(p => p.manuelInfo?.subject));
    if (new Set(free.map(p => p.manuelInfo?.subject).filter(Boolean)).size < 2 || subjectIn(seriesOfProduct(free[0]))) return;
    groups.delete(key);
    list.forEach(p => { const k = p.series ? key : keyOf(withSubject(seriesOfProduct(p), p.manuelInfo?.subject || main)); if (!p.series) title.set(p, withSubject(seriesOfProduct(p), p.manuelInfo?.subject || main)); groups.set(k, [...(groups.get(k) || []), p]); });
  });
  return [...groups].map(([key, list]) => {
    const books = list.map(p => ({ p, ...placeOf(p) }));
    const level = most(books.map(b => b.level));
    const order = Object.values(MANUEL_CLASSES).flat();
    const has = g => books.some(b => b.grade === g);
    const holes = Object.values(MANUEL_CLASSES).flatMap(l => { const at = l.map(has); return l.filter((g, i) => !at[i] && i > at.indexOf(true) && i < at.lastIndexOf(true) && at.includes(true)); });
    const at = b => { const i = order.indexOf(b.grade); return i < 0 ? 99 : i; };
    return {
      key, name: most(list.map(p => title.get(p) || seriesOfProduct(p))), title: most(list.map(seriesOfProduct)), publisher: most(list.map(publisherOf)), subject: most(list.map(p => p.manuelInfo?.subject)), level,
      books: books.sort((a, b) => at(a) - at(b) || a.p.name.localeCompare(b.p.name, 'fr', { numeric: true })),
      // An Arabic title is often made for some classes only; `noClass` = someone said it does not exist.
      grades: order.filter(has), missing: arabic(list[0].name) ? [] : holes.filter(g => !list.some(p => p.noClass?.includes(g))),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
export const seriesWith = (series, product) => series.find(s => s.books.some(b => b.p.id === product.id)) || null;

// Taken out of a series: it goes to the one its own name says, else to none ('-').
export function leaveSeries(product, series, products) {
  const home = seriesWith(allSeries(products.map(p => (p.id === product.id ? { ...p, series: '' } : p))), product);
  return home && home.key !== series.key ? { value: '', name: home.name } : { value: '-', name: '' };
}
// The books in no series whose name says the same one.
export const outWith = (product, products) => products.filter(p => p.isManuel && p.series === '-' && keyOf(seriesName(p.name)) === keyOf(seriesName(product.name)));

// The houses, each with its series. `names`: the ways it is written, more than one = to tidy.
export function allPublishers(products, series = allSeries(products)) {
  const m = new Map();
  products.filter(p => p.isManuel).forEach(p => { const e = publisherOf(p).trim(); const k = e ? publisherKey(e) : ''; if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  return [...m].map(([key, list]) => {
    const names = [...new Set(list.map(p => publisherOf(p).trim()).filter(Boolean))];
    return { key, name: most(list.map(p => publisherOf(p).trim())), names, books: list, series: series.filter(s => (s.publisher ? publisherKey(s.publisher) : '') === key) };
  }).sort((a, b) => !a.key - !b.key || b.books.length - a.books.length || a.name.localeCompare(b.name, 'fr'));
}
// What the other books of its series say, for a new title.
export function likeSeries(name, products, exceptId) {
  const key = keyOf(seriesName(name));
  const list = key.length > 3 ? products.filter(p => p.isManuel && p.id !== exceptId && keyOf(seriesOfProduct(p)) === key) : [];
  const subjects = [...new Set(list.map(p => p.manuelInfo?.subject).filter(Boolean))];
  return list.length ? { edition: most(list.map(publisherOf)), subject: subjects.length === 1 || subjectIn(name) ? most(list.map(p => p.manuelInfo?.subject)) : '' } : null;
}
// Two houses that look like one, written in Arabic and in French.
export const twinHouses = publishers => publishers.filter(x => x.key && arabic(x.name)).flatMap(x => { const y = publishers.find(o => o.key && !arabic(o.name) && sameHouse(x.name, o.name)); return y ? [{ key: `${y.key}+${x.key}`, names: [...y.names, ...x.names], books: [...y.books, ...x.books] }] : []; });
export const likePublisher = (typed, publishers) => (typed?.trim() && publishers.find(x => x.key && x.name !== typed.trim() && sameHouse(x.name, typed))?.name) || '';
export const knownPublisher = (typed, publishers) => (typed.trim() && publishers.find(x => x.key && x.key === publisherKey(typed))?.name) || typed;
