import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';

export function useServices() {
  const [state, setState] = useState({ services: [], loading: true, failed: false });
  useEffect(() => onSnapshot(collection(db, 'services'),
    s => setState({ services: s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, 'fr')), loading: false, failed: false }),
    err => { console.error(err); setState({ services: [], loading: false, failed: true }); }), []);
  return state;
}

const newId = () => `srv_${doc(collection(db, 'services')).id}`;

// `list`: [{ id?, data, cost }]; cost undefined = not touched (only an admin sees it).
export function saveServices(list) {
  const batch = writeBatch(db);
  list.forEach(({ id = newId(), data, cost }) => {
    batch.set(doc(db, 'services', id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
    if (cost !== undefined) batch.set(doc(db, 'productCosts', id), { basePriceCost: cost }, { merge: true });
  });
  return batch.commit();
}

export function removeService(id) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'services', id));
  return batch.commit(); // its cost stays: past sales still need it
}

