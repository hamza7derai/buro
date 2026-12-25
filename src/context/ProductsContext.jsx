import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { resolveCost } from '../lib/productCosts';
import { applyStock, setCounted } from '../lib/stockMoves';
import { findByCode, productCodes } from '../lib/codes';
import { isCounted } from '../lib/stock';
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
      setProducts(list.map(p => ({ ...p, path: p.slug && slugs.get(p.slug) === 1 ? p.slug : p.id })));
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

  const { user, userData } = useAuth();
  const by = userData?.displayName || user?.email || '';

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
