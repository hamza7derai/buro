import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

// The collections of children's stories, in the order they were added.
export function useStories() {
  const [state, setState] = useState({ list: [], loading: true, failed: false });
  useEffect(() => onSnapshot(collection(db, 'storySeries'),
    s => setState({ list: s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.createdAt?.seconds || Infinity) - (b.createdAt?.seconds || Infinity)), loading: false, failed: false }),
    err => { console.warn('storySeries', err.code); setState({ list: [], loading: false, failed: true }); }), []);
  return state;
}

export const newSeriesId = () => doc(collection(db, 'storySeries')).id;
export const saveSeries = (id, data, isNew = false) => setDoc(doc(db, 'storySeries', id), { ...data, ...(isNew && { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true });
export const deleteSeries = id => deleteDoc(doc(db, 'storySeries', id));
