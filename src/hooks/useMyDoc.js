import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

// One document followed by its id. Nothing is read while there is no id.
export function useMyDoc(col, id) {
  const [found, setFound] = useState(null);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(doc(db, col, id), s => setFound(s.exists() ? { id, ...s.data() } : null), err => { console.error(err); setFound(null); });
  }, [col, id]);
  return found?.id === id ? found : null;
}
