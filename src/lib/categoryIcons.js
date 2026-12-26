// Pictures of the first categories, found by a word of their name. A category
// can have its own picture (Produits → Catégories), which comes first.
const PICTURES = [
  [/fourniture/i, 'fournitures'],
  [/bureau|impression/i, 'bureau'],
  [/livre|culture/i, 'livres'],
  [/sac|accessoire/i, 'sacs'],
  [/jeu|[eé]lectronique/i, 'jeux'],
];

export function categoryImage(cat) {
  if (cat?.image) return cat.image;
  const found = PICTURES.find(([match]) => match.test(cat?.name || ''));
  return found ? `${import.meta.env.BASE_URL}images/icons/${found[1]}.webp` : '';
}
