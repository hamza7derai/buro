import { useState, useEffect, useMemo, useRef } from 'react';
import { useProducts } from './useProducts';
import { packTotals, withPrices } from '../lib/schoolLists';
import { db } from '../firebase';
import {
  collection, query, orderBy, onSnapshot,
  doc, setDoc, getDocs, writeBatch, serverTimestamp,
} from 'firebase/firestore';

// A pack keeps a short copy of what it holds (`contents`), so that its price is
// always counted with the prices of today, even in a list of packs.
export function usePacks() {
  const { products, variantBarcodeIndex } = useProducts();
  const [stored, setPacks] = useState([]);
  const [older, setOlder] = useState({}); // packs saved before `contents` existed
  const asked = useRef(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'packs'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, snap => {
      setPacks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    stored.filter(p => !p.contents && p.itemsCount && !asked.current.has(p.id)).forEach(p => {
      asked.current.add(p.id);
      getDocs(collection(db, 'packs', p.id, 'packItems'))
        .then(s => setOlder(o => ({ ...o, [p.id]: s.docs.map(d => d.data()) })))
        .catch(err => { console.error(err); asked.current.delete(p.id); });
    });
  }, [stored]);

  const packs = useMemo(() => stored.map(p => {
    const items = p.contents || older[p.id];
    return items?.length && products.length ? { ...p, contents: items, ...packTotals(withPrices(items, products, variantBarcodeIndex), p) } : p;
  }), [stored, older, products, variantBarcodeIndex]);

  const createPack = async (packId, data) => {
    await setDoc(doc(db, 'packs', packId), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const updatePack = async (packId, data) => {
    await setDoc(doc(db, 'packs', packId), {
      ...data,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  };

  const savePackItems = async (packId, items, idsToDelete = []) => {
    const batch = writeBatch(db);
    idsToDelete.forEach(id => batch.delete(doc(db, 'packs', packId, 'packItems', id)));
    items.forEach((item, index) => {
      const ref = item.id
        ? doc(db, 'packs', packId, 'packItems', item.id)
        : doc(collection(db, 'packs', packId, 'packItems'));
      batch.set(ref, {
        productId: item.productId || null,
        variantId: item.variantId || null,
        name: item.name || '',
        variantLabel: item.variantLabel || '',
        image: item.image || '',
        barcode: item.barcode || '',
        category: item.category || '',
        quantity: item.quantity || 1,
        unitPrice: item.unitPrice || 0,
        isRequired: item.isRequired !== false,
        isRemovable: item.isRemovable === true,
        lock: item.lock ?? null, // true or false when someone chose, see isLocked()
        order: index,
        listText: item.listText || '', // the line as written by the school
        check: item.check === true, // product guessed, not confirmed yet
      });
    });
    batch.set(doc(db, 'packs', packId), {
      contents: items.map(i => ({ productId: i.productId || null, variantId: i.variantId || null, quantity: i.quantity || 1, unitPrice: i.unitPrice || 0 })),
    }, { merge: true });
    await batch.commit();
  };

  const deletePack = async (packId) => {
    const itemsSnap = await getDocs(collection(db, 'packs', packId, 'packItems'));
    const batch = writeBatch(db);
    itemsSnap.forEach(d => batch.delete(d.ref));
    batch.delete(doc(db, 'packs', packId));
    await batch.commit();
  };

  const duplicatePack = async (pack) => {
    const itemsSnap = await getDocs(collection(db, 'packs', pack.id, 'packItems'));
    const newRef = doc(collection(db, 'packs'));
    const { id, createdAt, updatedAt, ...rest } = pack;
    await setDoc(newRef, {
      ...rest,
      name: pack.name + ' (copie)',
      status: 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const batch = writeBatch(db);
    itemsSnap.forEach(d => {
      batch.set(doc(collection(db, 'packs', newRef.id, 'packItems')), d.data());
    });
    await batch.commit();
    return newRef.id;
  };

  return { packs, loading, createPack, updatePack, savePackItems, deletePack, duplicatePack };
}
