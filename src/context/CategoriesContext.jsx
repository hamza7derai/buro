import { createContext, useContext, useState, useEffect } from 'react';
import { db } from '../firebase';
import { freeSlug } from '../lib/categoryMoves';
import { collection, query, orderBy, onSnapshot, doc, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';

const CategoriesContext = createContext(null);

export function CategoriesProvider({ children }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'categories'), orderBy('order'));
    return onSnapshot(q, snap => {
      setCategories(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  const mainCategories = categories.filter(c => !c.parentId);
  const subCategoriesOf = (parentId) => categories.filter(c => c.parentId === parentId);

  // categoryPath entries and pack item `category` fields are sometimes a Firestore
  // category doc id and sometimes free text (POS quick-add) — resolve to a readable
  // name either way, never let a raw doc id leak into the UI
  const getCategoryName = (idOrName) => {
    if (!idOrName) return '';
    return categories.find(c => c.id === idOrName)?.name || (categories.length && /^[A-Za-z0-9]{20}$/.test(idOrName) ? '' : idOrName);
  };

  const addCategory = async (name, parentId = null, nameAr = '') => {
    const ref = doc(collection(db, 'categories'));
    const last = Math.max(-1, ...categories.filter(c => (c.parentId || null) === (parentId || null)).map(c => c.order || 0));
    await setDoc(ref, {
      name: name.trim(),
      nameAr: nameAr || '',
      slug: freeSlug(name, categories),
      icon: '',
      image: '',
      parentId: parentId || null,
      order: last + 1,
      isVisible: true,
      productCount: 0,
      createdAt: serverTimestamp(),
    });
    return ref.id;
    return ref.id;
  };

  // Several categories at once: { id: data }, or { id: null } to delete one.
  // Products are moved first, with updateMany() (see lib/categoryMoves.js).
  const saveCategories = changes => {
    const batch = writeBatch(db);
    Object.entries(changes).forEach(([id, data]) => (data ? batch.update(doc(db, 'categories', id), data) : batch.delete(doc(db, 'categories', id))));
    return batch.commit();
  };

  const getCategory = (idOrName) => {
    if (!idOrName) return null;
    return categories.find(c => c.id === idOrName || c.name === idOrName) || null;
  };

  return (
    <CategoriesContext.Provider value={{ categories, mainCategories, subCategoriesOf, getCategoryName, getCategory, addCategory, saveCategories, loading }}>
      {children}
    </CategoriesContext.Provider>
  );
}

export function useCategories() {
  return useContext(CategoriesContext);
}
