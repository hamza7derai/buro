import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, query, orderBy, onSnapshot, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

export function useSuppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'suppliers'), orderBy('name'));
    return onSnapshot(q, snap => {
      setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  const addSupplier = async ({ name, phone = '', email = '', address = '', notes = '', discount = null, owns = [] }) => {
    const ref = doc(collection(db, 'suppliers'));
    await setDoc(ref, {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      notes: notes.trim(),
      discount, owns,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  };

  // `owns`: the publishers, brands or series that are his. `discount`: his usual one.
  const updateSupplier = (id, data) => updateDoc(doc(db, 'suppliers', id), { ...data, updatedAt: serverTimestamp() });

  return { suppliers, addSupplier, updateSupplier, loading };
}
