import { flat } from './codes';
import { pathOf } from './shop';

// Three levels at most: category, subcategory, type.
export const LEVELS = ['Catégorie', 'Sous-catégorie', 'Type'];
const key = c => c?.parentId || null;
export const childrenOf = (id, cats) => cats.filter(c => key(c) === (id || null)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export function chainOf(id, cats) { // from the top down to this one
  const chain = [];
  for (let c = cats.find(x => x.id === id); c && chain.length < 5; c = cats.find(x => x.id === key(c))) chain.unshift(c);
  return chain;
}
const height = (id, cats) => 1 + Math.max(0, ...childrenOf(id, cats).map(c => height(c.id, cats)));

// The address of a category on the site. It never changes afterwards, so that a
// link already shared keeps working.
export function freeSlug(name, cats) {
  const base = flat(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'categorie';
  let slug = base;
  for (let i = 2; cats.some(c => c.slug === slug); i += 1) slug = `${base}-${i}`;
  return slug;
}

// A product's path with ids only (old products hold names).
function idsOf(p, cats) {
  let parent = null;
  let lost = false;
  return pathOf(p).filter(Boolean).map(v => {
    const c = !lost && childrenOf(parent, cats).find(x => x.id === v || x.name === v);
    if (!c) { lost = true; return v; }
    parent = c.id;
    return c.id;
  });
}
export const productsIn = (id, cats, products) => products.filter(p => !p.isManuel && idsOf(p, cats).includes(id));

const change = (p, path) => ({ id: p.id, data: { categoryId: path[0] || null, categoryPath: path, subcategory: path[1] || '' } });
const differs = (p, path) => path.join('/') !== (p.categoryPath || []).join('/');

// The products to change when a category gets a new place (or, with the same
// place, a new name: products that hold the old name then follow by id).
export function moveProducts(cat, parentId, cats, products) {
  const above = chainOf(parentId, cats).map(c => c.id);
  return products.filter(p => !p.isManuel).map(p => {
    const ids = idsOf(p, cats);
    const at = ids.indexOf(cat.id);
    return at < 0 ? null : { p, path: [...above, ...ids.slice(at)] };
  }).filter(x => x && differs(x.p, x.path)).map(x => change(x.p, x.path));
}

// Its products, all sent to another category.
export const emptyInto = (cat, targetId, cats, products) => productsIn(cat.id, cats, products).map(p => change(p, chainOf(targetId, cats).map(c => c.id)));

export function placesFor(cat, cats) {
  const inside = new Set();
  const walk = id => { inside.add(id); childrenOf(id, cats).forEach(c => walk(c.id)); };
  walk(cat.id);
  const room = 3 - height(cat.id, cats); // how deep its new parent can be
  return cats.filter(c => !inside.has(c.id) && chainOf(c.id, cats).length <= room);
}
