import { db } from '../firebase';
import { collection, doc, increment, serverTimestamp, runTransaction } from 'firebase/firestore';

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

function movement(product, variant, delta, meta) {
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
    createdAt: serverTimestamp(),
  };
}

// Online packs hold several products: expand them. `units` is the size of a box.
export function toStockLines(items, sign) {
  return items.flatMap(i => {
    const qty = (i.quantity ?? i.qty ?? 0) * (i.units || 1);
    if (i.components?.length) {
      return i.components.map(c => ({ productId: c.productId, variantId: c.variantId || null, delta: sign * qty * (c.quantity || 1) }));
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
  const unknown = [];

  for (const l of lines) {
    if (!productById.has(l.productId)) { unknown.push(l); continue; }
    perProduct.set(l.productId, (perProduct.get(l.productId) || 0) + l.delta);
    const key = `${l.productId}/${l.variantId || ''}`;
    perLine.set(key, (perLine.get(key) || 0) + l.delta);
  }

  for (const [id, delta] of perProduct) {
    writer.update(doc(db, 'products', id), {
      totalStock: increment(delta),
      ...(SOLD[meta.type] && { totalSold: increment(-delta) }),
      updatedAt: serverTimestamp(),
    });
  }
  for (const [key, delta] of perLine) {
    const product = productById.get(key.split('/')[0]);
    const variant = variantByKey.get(key);
    if (variant && product.stockByVariant !== false) {
      writer.update(doc(db, 'products', product.id, 'variants', variant.id), {
        stock: increment(delta), updatedAt: serverTimestamp(),
      });
    }
    writer.set(doc(collection(db, 'stockMovements')), movement(product, variant, delta, meta));
  }
  return unknown;
}

// Sets the real quantity found on the shelf. For a product with colors, pass
// either one total, or `byVariant` = { variantId: quantity }.
export async function setCounted(product, { total, byVariant = null }, meta) {
  const qty = byVariant ? Object.values(byVariant).reduce((s, n) => s + n, 0) : total;
  return runTransaction(db, async tx => {
    const ref = doc(db, 'products', product.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('product-missing');
    const before = snap.data().totalStock ?? 0;
    tx.update(ref, {
      totalStock: qty,
      countedAt: serverTimestamp(),
      ...(product.hasVariants && { stockByVariant: !!byVariant }),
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
