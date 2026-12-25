import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { resolveCost } from '../lib/productCosts';
import {
  collection, collectionGroup, query, orderBy, onSnapshot,
  doc, updateDoc, serverTimestamp,
  getDocs, writeBatch, increment, deleteField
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
      setProducts(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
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

  const getCost = useCallback((product, variant = null) => resolveCost(costs, product, variant), [costs]);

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
      if (p.isVisible === false) return;
      items.push({
        productId: p.id,
        variantId: null,
        name: p.name,
        variantLabel: '',
        barcode: p.barcode || '',
        sku: p.sku || '',
        priceSell: p.basePriceSell || 0,
        stock: p.totalStock ?? 0,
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

  // Update a product
  const updateProduct = async (productId, data) => {
    const ref = doc(db, 'products', productId);
    await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
  };

  // Create a product with a pre-generated id (used by the full ProductForm,
  // since Storage uploads need the id before the doc exists)
  // `basePriceCost` is null when the user can't see buy prices.
  const createProductFull = async (productId, data, basePriceCost = null) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', productId), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (basePriceCost !== null) {
      batch.set(doc(db, 'productCosts', productId), { basePriceCost, variants: {}, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  };

  // Full overwrite-merge update (used by the full ProductForm)
  const updateProductFull = async (productId, data, basePriceCost = null) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', productId), {
      ...data,
      ...(basePriceCost !== null && { basePriceCost: deleteField() }),
      updatedAt: serverTimestamp(),
    }, { merge: true });
    if (basePriceCost !== null) {
      batch.set(doc(db, 'productCosts', productId), { basePriceCost, updatedAt: serverTimestamp() }, { merge: true });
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
      batch.set(ref, {
        options: v.options,
        label: v.label,
        image: v.image || '',
        priceSell,
        // Not moved to productCosts yet and not ours to move: keep it as it is.
        ...(!withCosts && v.legacyCost !== undefined && { priceCost: v.legacyCost }),
        stock: v.stock || 0,
        minStock: v.minStock ?? 3,
        barcode: v.barcode || '',
        sku: v.sku || '',
        isActive: true,
        updatedAt: serverTimestamp(),
      });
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

  // Deduct stock after sale (uses batch for atomicity)
  const deductStock = async (cartItems) => {
    const batch = writeBatch(db);

    // Aggregate quantity sold per product/variant — a cart can hold multiple
    // lines for the same product (e.g. two variants), so each ref must only
    // be batch.update()'d once with the combined deduction.
    const productDeductions = new Map();
    const variantDeductions = new Map();

    for (const item of cartItems) {
      const pEntry = productDeductions.get(item.productId) || {
        totalStock: item.product?.totalStock ?? item.stock ?? 0,
        qty: 0,
      };
      pEntry.qty += item.qty;
      productDeductions.set(item.productId, pEntry);

      if (item.variantId) {
        const vKey = `${item.productId}/${item.variantId}`;
        const vEntry = variantDeductions.get(vKey) || {
          productId: item.productId,
          variantId: item.variantId,
          stock: item.stock ?? 0,
          qty: 0,
        };
        vEntry.qty += item.qty;
        variantDeductions.set(vKey, vEntry);
      }
    }

    for (const [productId, { totalStock, qty }] of productDeductions) {
      const newTotal = Math.max(0, totalStock - qty);
      batch.update(doc(db, 'products', productId), {
        totalStock: newTotal,
        isOutOfStock: newTotal <= 0,
        totalSold: increment(qty),
        updatedAt: serverTimestamp(),
      });
    }

    for (const { productId, variantId, stock, qty } of variantDeductions.values()) {
      batch.update(doc(db, 'products', productId, 'variants', variantId), {
        stock: Math.max(0, stock - qty),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  };

  const value = {
    products, searchableItems, loading, updateProduct, deductStock,
    getCost, costsLoaded, deleteProduct,
    createProductFull, updateProductFull, saveVariants,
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
