import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { useProducts } from './useProducts';
import {
  collection, query, orderBy, onSnapshot,
  doc, setDoc, deleteDoc, writeBatch, serverTimestamp, updateDoc,
} from 'firebase/firestore';

export function usePurchaseOrders() {
  const { moveStock } = useProducts();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'purchaseOrders'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, snap => {
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  // Format: BC-YYYY-MM-DD-NNN, sequenced per day from already-loaded orders
  function generateOrderNumber() {
    const today = new Date();
    const prefix = `BC-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}-`;
    const todayCount = orders.filter(o => o.orderNumber?.startsWith(prefix)).length;
    return prefix + String(todayCount + 1).padStart(3, '0');
  }

  const createPurchaseOrder = async (orderId, data) => {
    await setDoc(doc(db, 'purchaseOrders', orderId), data);
  };

  const updatePurchaseOrder = async (orderId, data) => {
    await setDoc(doc(db, 'purchaseOrders', orderId), data, { merge: true });
  };

  const deletePurchaseOrder = async (orderId) => {
    await deleteDoc(doc(db, 'purchaseOrders', orderId));
  };

  // `lines` holds what arrived now, one entry per received item:
  // { index, qty, cost, productId } or { index, qty, cost, newProduct: { name, barcode, price } }
  const receivePurchaseOrder = async (order, lines) => {
    const batch = writeBatch(db);
    const items = order.items.map(i => ({ ...i }));
    const meta = { type: 'receive', refId: order.id, ref: order.orderNumber, note: order.supplierName || '' };
    const stockLines = [];

    lines.forEach(({ index, qty, cost, productId, newProduct }) => {
      let id = productId;
      if (newProduct) {
        const ref = doc(collection(db, 'products'));
        id = ref.id;
        const { name, barcode, price } = newProduct;
        batch.set(ref, {
          name, barcode, codes: [],
          slug: name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
          description: '', shortDescription: '', mainImage: '', gallery: [],
          categoryId: null, categoryPath: [], subcategory: '', tags: [], brand: '',
          type: 'standard', isManuel: false, isPack: false, manuelInfo: null,
          basePriceSell: price, basePriceWholesale: 0, promo: { enabled: false },
          hasVariants: false, variantTypes: [], variantOptions: {},
          totalStock: qty, countedAt: serverTimestamp(), lowStockThreshold: 3,
          bulkOffersEnabled: false, bulkOffers: [], status: 'active',
          // Hidden from the website until someone adds a photo and a category.
          isVisible: false, isFeatured: false, badge: null,
          relatedProductIds: [], frequentlyBoughtWith: [],
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        batch.set(doc(collection(db, 'stockMovements')), {
          productId: id, variantId: null, name, variantLabel: '', delta: qty, ...meta, by: '', createdAt: serverTimestamp(),
        });
      } else {
        stockLines.push({ productId: id, delta: qty });
      }
      if (cost > 0) {
        batch.set(doc(db, 'productCosts', id), { basePriceCost: cost, updatedAt: serverTimestamp() }, { merge: true });
      }
      items[index] = {
        ...items[index],
        productId: id,
        isNewProduct: false,
        barcode: items[index].barcode || newProduct?.barcode || '',
        quantityReceived: (items[index].quantityReceived || 0) + qty,
      };
    });

    moveStock(batch, stockLines, meta);
    const complete = items.every(i => (i.quantityReceived || 0) >= (i.quantityOrdered || 0));
    batch.update(doc(db, 'purchaseOrders', order.id), {
      status: complete ? 'reçue' : 'partielle',
      receivedAt: serverTimestamp(),
      items,
    });
    await batch.commit();
    return { complete, items };
  };

  // For orders that will never be received here: the stock is left alone.
  const closePurchaseOrder = async (orderId) => {
    await updateDoc(doc(db, 'purchaseOrders', orderId), { status: 'clôturée', closedAt: serverTimestamp() });
  };

  return {
    orders, loading, generateOrderNumber,
    createPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, receivePurchaseOrder, closePurchaseOrder,
  };
}
