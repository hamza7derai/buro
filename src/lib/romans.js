import { flat } from './codes';
import { isSoldOut } from './shop';

// Romans, for readers. Novels asked by a teacher and children's stories have
// their own shelves (`isRomans` leaves them out).
export const isRomans = c => !!c && /^romans?\b/.test(flat(c.name).trim()) && !/scolaire|ecole/.test(flat(c.name));
export function romansShelf(tree) {
  for (const main of tree) {
    const sub = main.children.find(isRomans);
    if (sub) return { main, sub, books: sub.products.map(readRoman) };
  }
  return null;
}

export const ROMAN_GENRES = ['Horreur', 'Romance', 'Crime', 'Fantastique', 'Science-fiction', 'Historique'];
export const LANGS = [['Arabe', 'العربية'], ['Français', 'Français'], ['Anglais', 'English']];

const PARTS = ['الاول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'];
const PART = /[\s(,:–-]*(?:tome|partie|part|vol(?:ume)?\.?|t\.)\s*(\d+)\)?/i;
const PART_AR = /[\s(,:–-]*(?:الجزء|ج)\s*(\d+|الأول|الاول|الثاني|الثالث|الرابع|الخامس)\)?/;

// What was typed in "Livre" first, then what the name says: "Titre - Auteur",
// "Titre (Auteur)", "Tome 2", "الجزء الثاني".
export function readRoman(p) {
  const b = p.bookInfo || {};
  let title = (p.name || '').trim();
  let author = (b.author || '').trim();
  const m = title.match(PART) || title.match(PART_AR);
  const found = m ? Number(m[1]) || PARTS.indexOf(flat(m[1])) + 1 : 0;
  const whole = title;
  if (m) title = title.replace(m[0], ' ').trim();
  const by = title.match(/^(.+?)\s+[-–]\s*\.?\s*([^-–]+)$/) || title.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (by && (!author || flat(author).includes(flat(by[2])) || flat(by[2]).includes(flat(author)))) { title = by[1].trim(); author ||= by[2].trim(); }
  const series = (b.series || '').trim() || (found ? title : '');
  const part = Number(b.part) || found;
  const text = `${title} ${author}`;
  const lang = LANGS.some(([k]) => k === b.language) ? b.language : /[\u0600-\u06ff]/.test(text) ? 'Arabe' : /\b(the|of|and|a|in|my|you)\b/i.test(title) && !/\b(le|la|les|un|une|de|des|du)\b/i.test(title) ? 'Anglais' : 'Français';
  const genres = (Array.isArray(b.genres) && b.genres.length ? b.genres : [b.genre?.fr || b.genre]).filter(g => g && typeof g === 'string' && !/^romans?$/i.test(g));
  return { p, title: b.series && found ? whole : title || whole, author, series, part, lang, genres, pick: (b.pick || '').trim(), order: isSoldOut(p) };
}

const same = (a, b) => !!a && !!b && flat(a).trim() === flat(b).trim();
export const byAuthor = (books, author) => books.filter(x => same(x.author, author));
export const seriesOfRoman = (books, one) => (one.series ? books.filter(x => same(x.series, one.series) && (!x.author || !one.author || same(x.author, one.author))).sort((a, b) => a.part - b.part) : []);
export function allSeries(books) {
  const done = new Set();
  return books.filter(x => x.series).map(x => seriesOfRoman(books, x)).filter(s => s.length > 1 && !done.has(s[0].p.id) && done.add(s[0].p.id));
}
// In stock first, then by title.
export const sortRomans = list => [...list].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'fr', { numeric: true }) || a.part - b.part);

export const askRoman = ({ title = '', author = '', lang = '' } = {}) => ['Bonjour, je cherche un roman.', `Titre : ${title}`, `Auteur : ${author}`, ...(lang ? [`Langue : ${lang}`] : [])].join('\n');

// ─── Sorting the three shelves, once or when a book is in the wrong place ───
export const SHELVES = [
  ['romans', 'Romans', c => isRomans(c)],
  ['ecole', 'Romans scolaires', c => /scolaire/.test(flat(c.name)) && /roman|histoire/.test(flat(c.name))],
  ['enfants', 'Histoires pour enfants', c => /enfant/.test(flat(c.name)) && /histoire|conte|roman/.test(flat(c.name))],
];
const KIDS = /bibliobus|قصص|سلسله الطفل|petit|sarah et jalil|boucle d.or|shepherd boy|\bcontes?\b/;
const SCHOOL = /boite a merveille|antigone|dernier jour d.un condamne|candide|goriot|avare|parure|ficelle|bourgeois gentil|اللص والكلاب|في الطفوله|اهل الكهف|الحي اللاتيني/;
export function guessShelf(p, now) {
  if (p.story) return now;
  const n = flat(p.name);
  return SCHOOL.test(n) ? 'ecole' : KIDS.test(n) ? 'enfants' : now;
}
