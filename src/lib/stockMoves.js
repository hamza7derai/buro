import { db } from '../firebase';
import { collection, doc, increment, serverTimestamp, runTransaction } from 'firebase/firestore';
import { isMade, openPacks } from './compose';

// Every change of quantity goes through this file, so it is always a
// difference (+/-) applied by the server, never an old total written back,
// and always leaves a line in /stockMovements.

export const MOVE_LABELS = {
  sale: 'Vente',
  return: 'Retour',
  order: 'Commande en ligne',
  order_cancel: 'Commande annulée',
  receive: 'Arrivage fournisseur',
  receive_cancel: 'Arrivage annulé',
  supplier_return: 'Retour au fournisseur',
  count: 'Comptage',
  correction: 'Correction',
  loss: 'Perte',
  brought: 'Reçu du client',
  bag: 'Mis dans un sac',
  bag_out: "Retiré d'un sac",
  open: 'Pack ouvert',
};

export const KIND_LABELS = { return: 'RETOUR', brought: 'REÇU' };

const SOLD = { sale: 1, order: 1, bag: 1, return: -1, order_cancel: -1, bag_out: -1 };

function movement(product, variant, delta, meta, pack = null) {
  return {
    productId: product.id,
    variantId: variant?.id || null,
    name: product.name || '',
    variantLabel: variant?.label || '',
    delta,
    type: meta.type,
    refId: meta.refId || null,
    ref: meta.ref || '',
    note: meta.note || '',
    by: meta.by || '',
    ...(pack && { pack }),
    createdAt: serverTimestamp(),
  };
}

// Online packs hold several products: expand them. `units` is the size of a box.
export function toStockLines(items, sign) {
  return items.flatMap(i => {
    const qty = (i.quantity ?? i.qty ?? 0) * (i.units || 1);
    if (i.components?.length) {
      return i.components.map((c, n) => ({
        productId: c.productId, variantId: c.variantId || null, delta: sign * qty * (c.quantity || 1),
        ...(i.made && { pack: { id: i.productId, name: i.name || '', delta: n ? 0 : sign * qty } }),
      }));
    }
    return [{ productId: i.productId, variantId: i.variantId || null, delta: sign * qty }];
  }).filter(l => l.productId && l.delta);
}

// `writer` is a batch or a transaction. Lines whose product was deleted are
// returned instead of making the whole sale fail.
export function applyStock(writer, { products, variants }, lines, meta) {
  const productById = new Map(products.map(p => [p.id, p]));
  const variantByKey = new Map(variants.map(v => [`${v.productId}/${v.id}`, v]));
  const perProduct = new Map();
  const perLine = new Map();
  const packs = new Map();
  const unknown = [];

  // A pack made by the shop has no stock: what it holds moves instead.
  for (const l of openPacks(lines, products)) {
    if (!productById.has(l.productId)) { unknown.push(l); continue; }
    perProduct.set(l.productId, (perProduct.get(l.productId) || 0) + l.delta);
    if (l.pack?.delta && productById.has(l.pack.id)) packs.set(l.pack.id, (packs.get(l.pack.id) || 0) + l.pack.delta);
    const key = `${l.productId}/${l.variantId || ''}/${l.pack?.id || ''}`;
    const was = perLine.get(key);
    perLine.set(key, { delta: (was?.delta || 0) + l.delta, pack: l.pack ? { ...l.pack, delta: (was?.pack.delta || 0) + l.pack.delta } : null });
  }

  for (const [id, delta] of perProduct) {
    writer.update(doc(db, 'products', id), {
      totalStock: increment(delta),
      ...(SOLD[meta.type] && { totalSold: increment(-delta) }),
      updatedAt: serverTimestamp(),
    });
  }
  if (SOLD[meta.type]) packs.forEach((delta, id) => writer.update(doc(db, 'products', id), { totalSold: increment(-delta), updatedAt: serverTimestamp() }));
  for (const [key, { delta, pack }] of perLine) {
    const [productId, variantId] = key.split('/');
    const product = productById.get(productId);
    const variant = variantByKey.get(`${productId}/${variantId}`);
    if (variant && product.stockByVariant !== false) {
      writer.update(doc(db, 'products', product.id, 'variants', variant.id), {
        stock: increment(delta), updatedAt: serverTimestamp(),
      });
    }
    writer.set(doc(collection(db, 'stockMovements')), movement(product, variant, delta, meta, pack));
  }
  return unknown;
}

// Sets the real quantity found on the shelf. For a product with colors, pass
// either one total, or `byVariant` = { variantId: quantity }. `byColor`: the colors
// were already saved (product form), `total` is their sum.
export async function setCounted(product, { total, byVariant = null, byColor = false }, meta) {
  if (isMade(product)) throw new Error('made');
  const qty = byVariant ? Object.values(byVariant).reduce((s, n) => s + n, 0) : total;
  return runTransaction(db, async tx => {
    const ref = doc(db, 'products', product.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('product-missing');
    const before = snap.data().totalStock ?? 0;
    tx.update(ref, {
      totalStock: qty,
      countedAt: serverTimestamp(),
      ...(product.hasVariants && { stockByVariant: !!byVariant || byColor }),
      updatedAt: serverTimestamp(),
    });
    if (byVariant) {
      Object.entries(byVariant).forEach(([id, n]) => {
        tx.update(doc(db, 'products', product.id, 'variants', id), { stock: n, updatedAt: serverTimestamp() });
      });
    }
    tx.set(doc(collection(db, 'stockMovements')), { ...movement(product, null, qty - before, meta), before, after: qty });
    return { before, after: qty };
  });
}
