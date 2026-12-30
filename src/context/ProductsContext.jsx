import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { resolveCost, supplierPrice } from '../lib/productCosts';
import { applyStock, setCounted } from '../lib/stockMoves';
import { findByCode, productCodes } from '../lib/codes';
import { isCounted } from '../lib/stock';
import { isMade, madeCost, withMadeStock } from '../lib/compose';
import { planChanges } from '../lib/productSmart';
import {
  collection, collectionGroup, query, orderBy, onSnapshot,
  doc, updateDoc, serverTimestamp,
  getDocs, writeBatch, increment, deleteField, arrayUnion
} from 'firebase/firestore';

const ProductsContext = createContext(null);

export function ProductsProvider({ children }) {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Variants are never loaded with the product list (that's the N+1 query this
  // context exists to avoid) — they're fetched on demand and cached here so a
  // product's variants are only ever fetched once per session.
  const [variantsByProduct, setVariantsByProduct] = useState({});
  const pendingVariantFetches = useRef({});

  // Flat index of every variant's barcode, kept live via a single collectionGroup
  // listener — needed so POS barcode scanning can match variant barcodes (exact
  // and partial/suffix) without a per-scan round trip.
  const [variantBarcodeIndex, setVariantBarcodeIndex] = useState([]);

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('name'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const slugs = new Map();
      list.forEach(p => slugs.set(p.slug, (slugs.get(p.slug) || 0) + 1));
      // Arabic names all give the same slug ("-----"): those use the id instead.
      setProducts(withMadeStock(list.map(p => ({ ...p, path: p.slug && slugs.get(p.slug) === 1 ? p.slug : p.id }))));
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const q = collectionGroup(db, 'variants');
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setVariantBarcodeIndex(snapshot.docs.map(d => ({
        id: d.id,
        productId: d.ref.parent.parent.id,
        ...d.data(),
      })));
    });
    return unsubscribe;
  }, []);

  // Buy prices, admin only. `costsLoaded` stays false if they can't be read, so
  // that a missing price is never mistaken for an empty one and saved over.
  const [costs, setCosts] = useState({});
  const [costsLoaded, setCostsLoaded] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = onSnapshot(collection(db, 'productCosts'), (snapshot) => {
      setCosts(Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()])));
      setCostsLoaded(true);
    }, (err) => {
      console.error('Buy prices unavailable:', err);
      setCostsLoaded(false);
    });
    return () => { unsubscribe(); setCosts({}); setCostsLoaded(false); };
  }, [isAdmin]);

  // A pack made by the shop costs what is inside.
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const getCost = useCallback((product, variant = null) => {
    const made = byId.get(product?.id);
    return (isMade(made) && madeCost(made, byId, p => resolveCost(costs, p))) || resolveCost(costs, product, variant);
  }, [costs, byId]);
  const getSupplierPrice = useCallback(product => supplierPrice(costs[product?.id]), [costs]);

  // Fetch (and cache) the variants subcollection for one product. Safe to call
  // repeatedly — concurrent/duplicate calls share the same in-flight request.
  const fetchVariants = useCallback(async (productId) => {
    if (variantsByProduct[productId]) return variantsByProduct[productId];
    if (pendingVariantFetches.current[productId]) return pendingVariantFetches.current[productId];

    const promise = getDocs(collection(db, 'products', productId, 'variants')).then(snap => {
      const variants = snap.docs.map(v => ({ id: v.id, ...v.data() }));
      setVariantsByProduct(prev => ({ ...prev, [productId]: variants }));
      delete pendingVariantFetches.current[productId];
      return variants;
    });
    pendingVariantFetches.current[productId] = promise;
    return promise;
  }, [variantsByProduct]);

  // Flat searchable list for POS: one row per simple product, one row per
  // hasVariants product (variant choice happens on demand when adding to cart).
  const searchableItems = useMemo(() => {
    const items = [];
    products.forEach(p => {
      items.push({
        productId: p.id,
        variantId: null,
        name: p.name,
        variantLabel: '',
        barcode: p.barcode || '',
        sku: p.sku || '',
        priceSell: p.basePriceSell || 0,
        stock: p.totalStock ?? 0,
        counted: isCounted(p),
        codes: productCodes(p),
        minStock: p.lowStockThreshold ?? 3,
        image: p.mainImage || '',
        famille: p.categoryPath?.[0] || p.famille || '',
        brand: p.brand || '',
        tags: p.tags || [],
        isManuel: p.isManuel || false,
        hasVariants: p.hasVariants || false,
        product: p,
        variant: null,
      });
    });
    return items;
  }, [products]);

  const { user, userData } = useAuth();
  const by = userData?.displayName || user?.email || '';

  // Every change of a sell price leaves a line, written with the price itself.
  const notePrice = (batch, product, before, after, variantLabel = '') => {
    if (Math.abs((before || 0) - (after || 0)) < 0.005) return;
    batch.set(doc(collection(db, 'priceChanges')), {
      productId: product.id, name: product.name || '', variantLabel, before: before || 0, after: after || 0, by, createdAt: serverTimestamp(),
    });
  };

  // A few hundred writes at most go together; each product stays whole.
  // Returns how many products were saved.
  const inBatches = async (list, size, write) => {
    let done = 0;
    for (let i = 0; i < list.length;) {
      const batch = writeBatch(db);
      let weight = 0;
      const from = i;
      while (i < list.length && (i === from || weight + size(list[i]) <= 450)) { weight += size(list[i]); write(batch, list[i]); i += 1; }
      try { await batch.commit(); } catch (err) { err.done = done; throw err; }
      done = i;
    }
    return done;
  };

  // `writer` is a batch or a transaction.
  const writePrices = (writer, { product, before, after, colors }) => {
    const prices = colors.map(c => c.after);
    writer.update(doc(db, 'products', product.id), {
      basePriceSell: after,
      ...(colors.length && { variantMinPrice: Math.min(...prices), variantPricesVary: Math.min(...prices) !== Math.max(...prices) }),
      ...(product.bulkOffers?.length && { bulkOffers: product.bulkOffers.map(l => ({ ...l, savingsPercent: after > 0 ? Math.max(0, Math.round((1 - (l.unitPrice || 0) / after) * 100)) : 0 })) }),
      updatedAt: serverTimestamp(),
    });
    notePrice(writer, product, before, after);
    colors.forEach(c => {
      if (c.before === c.after) return;
      writer.update(doc(db, 'products', product.id, 'variants', c.id), { priceSell: c.after, updatedAt: serverTimestamp() });
      notePrice(writer, product, c.before, c.after, c.label || '');
    });
  };
  const savePrices = plans => inBatches(plans.filter(planChanges), p => 2 + 2 * p.colors.length, writePrices);

  const updateMany = changes => inBatches(changes, () => 1, (batch, { id, data }) =>
    batch.update(doc(db, 'products', id), { ...data, updatedAt: serverTimestamp() }));

  // `list`: [{ id, data, cost, counted }]. `cost` is null without access to buy prices.
  const createProducts = list => inBatches(list, () => 2, (batch, { id, data, cost, counted }) => {
    batch.set(doc(db, 'products', id), { ...data, ...(counted && { countedAt: serverTimestamp() }), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    if (cost !== null && cost !== undefined) batch.set(doc(db, 'productCosts', id), { ...cost, variants: {}, updatedAt: serverTimestamp() });
  });

  // Update a product
  const updateProduct = async (productId, data) => {
    const ref = doc(db, 'products', productId);
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
  };

  // Create a product with a pre-generated id (used by the full ProductForm,
  // since Storage uploads need the id before the doc exists)
  // `cost` is null when the user can't see buy prices, otherwise
  // { basePriceCost, listPrice, discount } (see lib/productCosts.js).
  const createProductFull = async (productId, data, cost = null) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', productId), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (cost !== null) {
      batch.set(doc(db, 'productCosts', productId), { ...cost, variants: {}, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  };

  // Full overwrite-merge update (used by the full ProductForm)
  const updateProductFull = async (productId, data, cost = null) => {
    const batch = writeBatch(db);
    const old = products.find(p => p.id === productId);
    if (old && data.basePriceSell !== undefined) notePrice(batch, { ...old, name: data.name || old.name }, old.basePriceSell, data.basePriceSell);
    batch.set(doc(db, 'products', productId), {
      ...data,
      ...(cost !== null && { basePriceCost: deleteField() }),
      updatedAt: serverTimestamp(),
    }, { merge: true });
    if (cost !== null) {
      batch.set(doc(db, 'productCosts', productId), { ...cost, updatedAt: serverTimestamp() }, { merge: true });
    }
    await batch.commit();
  };

  const deleteProduct = async (productId) => {
    const variantsSnap = await getDocs(collection(db, 'products', productId, 'variants'));
    const batch = writeBatch(db);
    variantsSnap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(doc(db, 'productCosts', productId));
    batch.delete(doc(db, 'products', productId));
    await batch.commit();
  };

  // Save variant rows for a product, deleting any whose option combination was removed
  const saveVariants = async (productId, variants, idsToDelete = [], withCosts = false) => {
    const batch = writeBatch(db);
    idsToDelete.forEach(id => batch.delete(doc(db, 'products', productId, 'variants', id)));
    const activePrices = [];
    const variantCosts = {};
    for (const v of variants) {
      const ref = v.id
        ? doc(db, 'products', productId, 'variants', v.id)
        : doc(collection(db, 'products', productId, 'variants'));
      const priceSell = Number(v.priceSell) || 0;
      activePrices.push(priceSell);
      if (withCosts) variantCosts[ref.id] = v.priceCost || 0;
      const fields = {
        options: v.options,
        label: v.label,
        image: v.image || '',
        priceSell,
        minStock: v.minStock ?? 3,
        barcode: v.barcode || '',
        sku: v.sku || '',
        isActive: true,
        updatedAt: serverTimestamp(),
      };
      if (v.id) {
        const was = variantBarcodeIndex.find(x => x.id === v.id && x.productId === productId);
        if (was) notePrice(batch, products.find(p => p.id === productId) || { id: productId }, was.priceSell, priceSell, v.label);
        // `stockDelta` is only there when the quantity was edited in the form.
        batch.update(ref, {
          ...fields,
          ...(withCosts && { priceCost: deleteField() }),
          ...(v.stockDelta && { stock: increment(v.stockDelta) }),
        });
      } else {
        batch.set(ref, { ...fields, stock: v.stock || 0 });
      }
    }
    if (activePrices.length > 0) {
      const minPrice = Math.min(...activePrices);
      const maxPrice = Math.max(...activePrices);
      batch.update(doc(db, 'products', productId), {
        variantMinPrice: minPrice,
        variantPricesVary: minPrice !== maxPrice,
        updatedAt: serverTimestamp(),
      });
    }
    if (withCosts) {
      // mergeFields replaces the whole map, so removed variants disappear from it.
      batch.set(doc(db, 'productCosts', productId), {
        variants: variantCosts, updatedAt: serverTimestamp(),
      }, { mergeFields: ['variants', 'updatedAt'] });
    }
    await batch.commit();
    setVariantsByProduct(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  // Adds the stock changes of a sale, return, order... to a batch or transaction.
  const moveStock = (writer, lines, meta) =>
    applyStock(writer, { products, variants: variantBarcodeIndex }, lines, { by, ...meta });

  const countProduct = async (product, count, meta = {}) => {
    const result = await setCounted(product, count, { type: 'count', by, ...meta });
    // The cached colors now hold old quantities: fetch them again next time.
    setVariantsByProduct(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== product.id)));
    return result;
  };

  const findCode = (code) => findByCode(code, products, variantBarcodeIndex);

  const addCode = (productId, code) =>
    updateDoc(doc(db, 'products', productId), { codes: arrayUnion(code.trim()), updatedAt: serverTimestamp() });

  const value = {
    products, searchableItems, loading, updateProduct,
    moveStock, countProduct, findCode, addCode,
    getCost, getSupplierPrice, costs, costsLoaded, deleteProduct,
    createProductFull, updateProductFull, saveVariants, savePrices, writePrices, updateMany, createProducts,
    fetchVariants, variantBarcodeIndex, variantsByProduct,
  };

  return (
    <ProductsContext.Provider value={value}>
      {children}
    </ProductsContext.Provider>
  );
}

export function useProducts() {
  return useContext(ProductsContext);
}
