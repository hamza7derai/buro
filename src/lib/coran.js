import { flat } from './codes';
import { isSoldOut } from './shop';
import { getPrice } from './pricing';

// The Coran page reads everything in the name (as on the supplier's paper, in
// Arabic) and the tags: reading, size in cm, and what makes a copy different.
const SIZE = /(\d{1,2})\s*[×x*]\s*(\d{1,2})/i;
export const SIZES = [
  ['8×12', 'Poche'], ['10×14', 'Petit'], ['12×17', 'Moyen'], ['14×20', 'Courant'], ['17×24', 'Grand'], ['25×35', 'Très grand'],
];

export function readCoran(p) {
  const text = [p.name, ...(p.tags || [])].join(' ');
  const low = flat(text);
  if (!/مصحف|قرآن|القران/.test(text) && !/\bcoran\b/.test(low)) return null;
  const m = text.match(SIZE);
  const [w, h] = m ? [Number(m[1]), Number(m[2])].sort((a, b) => a - b) : [0, 0];
  const french = /francais|french/.test(low);
  const reading = /ورش|warsh/.test(low) ? 'Warsh' : /حفص|hafs/.test(low) ? 'Hafs' : '';
  const part = /جزء عم|juz amma/.test(low);
  const zip = /سحاب|fermeture/.test(low);
  const tajwid = /تجويد|tajwid/.test(low);
  return {
    w, h, size: w ? `${w}×${h}` : '', reading, french, part, zip, tajwid,
    kind: french ? 'Français' : reading,
    // Arabic Corans only: a French one without the word says nothing.
    type: tajwid ? 'Tajwid' : reading && !french ? 'Normal' : '',
    title: [part ? 'Juz Amma' : 'Coran', french ? 'en français' : reading].filter(Boolean).join(' '),
    facts: [w && `${w}×${h} cm`, zip && 'Fermeture éclair', tajwid ? 'Tajwid' : reading && !french && 'Normal'].filter(Boolean),
  };
}

// The category "Coran". Its types (Porte-Coran, Tasbih...) are not Corans: each
// has its own part at the bottom of the page.
export function coranShelf(tree) {
  for (const main of tree) {
    const sub = main.children.find(c => c.slug === 'coran' || flat(c.name).trim() === 'coran');
    if (!sub) continue;
    const typed = new Set(sub.children.flatMap(t => t.products.map(p => p.id)));
    return { main, sub, others: sub.children, corans: sub.products.filter(p => !typed.has(p.id)).map(p => ({ p, c: readCoran(p) || readCoran({ name: 'Coran', tags: [p.name] }) })) };
  }
  return null;
}

// Full Corans before parts, what is in stock first, then the smallest, the cheapest.
export const sortCorans = list => [...list].sort((a, b) => isSoldOut(a.p) - isSoldOut(b.p) || a.c.part - b.c.part || a.c.w - b.c.w || getPrice(a.p).price - getPrice(b.p).price);
