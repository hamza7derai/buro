import { flat } from './codes';
import { isMade } from './compose';
import { MANUEL_CLASSES, MANUEL_MATIERES } from './manuelLevels';
import { gradeIn, subjectIn } from './productSmart';
import { isSoldOut } from './shop';

// Books to revise for an exam (Chrono Bac, 20/20...). Not asked by the school,
// so never mixed with the school books. Pure.
export const isExams = c => !!c && /\b(revisions?|examens?|parascolaires?|soutien)\b/.test(flat(c.name));

const COLLECTIONS = [['Chrono Bac', /chrono\s*bac/], ['20/20', /20\s*\/\s*20/], ['Sigma', /\bsigma\b/]];
const TERM = /\bs(?:emestre)?\s*([12])\b|\b([12])\s*(?:er|e|eme|nd)?\s*semestre\b/;
const TERM_AR = /(?:الدوره|دوره|الاسدس|اسدس)\s*(?:ال)?(اولي|اول|ثانيه|ثاني|تانيه|تاني|1|2)/;
const GRADE = /\b(?:[1-6]\s*(?:ap|aep|ac|asc|apic|bac)|tcs?|tcl|cp|ce[1-6]|cm[1-3])\b/;

const SEVERAL = 'Plusieurs matières';

// Everything is read in the name: "20/20 Maths 3AC Semestre 1".
export function readExam(p) {
  const text = flat(p.name || '').replace(/\p{M}/gu, '');
  const m = text.match(TERM) || text.match(TERM_AR);
  const said = m && (m[1] || m[2]);
  const term = !m ? 0 : /^(2|ثاني|تاني)/.test(said) ? 2 : 1;
  // The semester goes first: "الدورة الأولى" is not a class. Then the subject is
  // what comes before the class: "Maths 2BAC SVT" is a maths book.
  const rest = m ? text.replace(m[0], ' ') : text;
  const at = rest.search(GRADE);
  const grade = gradeIn(rest) || p.manuelInfo?.grade || '';
  const pack = isMade(p) || /\bpack\b/.test(text);
  // One book for several subjects: "Tout-en-un", "3-en-1 Maths, SVT, PC".
  const many = text.match(/\b(tout|[2-9])\W?en\W?(un|1)\b/);
  return {
    p, term, pack, inside: many ? [...new Set((at > 0 ? rest.slice(0, at) : rest).split(/[^\p{L}\p{N}-]+/u).map(x => (x === 'pc' ? 'Physique' : subjectIn(x))).filter(Boolean))] : null,
    grade: Object.values(MANUEL_CLASSES).flat().find(c => c === grade) || grade,
    subject: pack ? '' : many ? SEVERAL : (at > 0 && subjectIn(rest.slice(0, at))) || subjectIn(rest) || p.manuelInfo?.subject || '',
    collection: COLLECTIONS.find(([, re]) => re.test(text))?.[0] || (p.brand || '').trim(),
  };
}

// Those of the shelf, and a manuel whose name says it is one.
const named = p => /chrono\s*bac|20\s*\/\s*20/.test(flat(p.name || ''));
export function examBooks(products, categories) {
  const shelves = new Set(categories.filter(isExams).flatMap(c => [c.id, c.name]));
  return products.filter(p => p.isVisible !== false && ((p.isManuel && named(p)) || p.categoryPath?.some(x => shelves.has(x)))).map(readExam);
}

// Is this book for that subject? One that names no subject is for all of them.
export const isFor = (b, subject) => (b.subject || 'Autres') === subject || (!!b.inside && (!b.inside.length || b.inside.includes(subject)));

const CLASSES = Object.values(MANUEL_CLASSES).flat();
const rank = (list, x) => { if (x === SEVERAL) return -1; const i = list.indexOf(x); return i < 0 ? 99 : i; };
export const examClasses = books => [...new Set(books.map(b => b.grade))].filter(Boolean).sort((a, b) => rank(CLASSES, a) - rank(CLASSES, b));
// The exam at the end of that class.
export const EXAM_OF = { 'CE6 / 6AP': 'Fin du primaire', '3AC': 'Régional', '1BAC': 'Régional', '2BAC': 'National' };

export const sortExams = list => [...list].sort((a, b) => isSoldOut(a.p) - isSoldOut(b.p) || a.term - b.term || a.p.name.localeCompare(b.p.name, 'fr', { numeric: true }));
export function bySubject(list) {
  const m = new Map();
  list.forEach(b => { const s = b.subject || 'Autres'; m.set(s, [...(m.get(s) || []), b]); });
  return [...m].sort((a, b) => rank(MANUEL_MATIERES, a[0]) - rank(MANUEL_MATIERES, b[0]));
}
