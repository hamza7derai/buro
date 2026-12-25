import { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'younasser_pos_cart';
const POSCartContext = createContext(null);

// kind: 'sale', 'return' (client gives it back) or 'brought' (a shop owner
// supplies it). The last two count as minus.
export const signOf = i => (i.kind === 'return' || i.kind === 'brought' ? -1 : 1);

// A box and a single unit of the same product are two separate lines.
export const lineKey = i => `${i.productId}|${i.variantId || ''}|${i.units || 1}|${i.kind || 'sale'}`;

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function POSCartProvider({ children }) {
  const saved = loadSaved();

  const [cart, setCart] = useState(saved?.cart || []);
  const [selectedClient, setSelectedClient] = useState(saved?.selectedClient || null);
  const [payType, setPayType] = useState(saved?.payType || 'Espèce');
  const [remiseGlobalDH, setRemiseGlobalDH] = useState(saved?.remiseGlobalDH || 0);
  const [montantRecu, setMontantRecu] = useState(saved?.montantRecu || '');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      cart, selectedClient, payType, remiseGlobalDH, montantRecu,
    }));
  }, [cart, selectedClient, payType, remiseGlobalDH, montantRecu]);

  function addToCart(item) {
    setCart(prev => {
      const key = lineKey(item);
      const existing = prev.find(c => lineKey(c) === key);
      if (existing) {
        return prev.map(c =>
          lineKey(c) === key
            ? { ...c, qty: c.qty + 1 }
            : c
        );
      }
      return [...prev, { ...item, qty: 1, remise: 0 }];
    });
  }

  function removeItem(index) {
    setCart(prev => prev.filter((_, i) => i !== index));
  }

  function changeQty(index, delta) {
    setCart(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], qty: updated[index].qty + delta };
      if (updated[index].qty <= 0) updated.splice(index, 1);
      return updated;
    });
  }

  function setQty(key, qty) {
    setCart(prev => prev.map(i => lineKey(i) === key ? { ...i, qty } : i));
  }

  function setKind(index, kind) {
    setCart(prev => {
      const changed = { ...prev[index], kind };
      const twin = prev.findIndex((i, n) => n !== index && lineKey(i) === lineKey(changed));
      if (twin < 0) return prev.map((i, n) => n === index ? changed : i);
      return prev.map((i, n) => n === twin ? { ...i, qty: i.qty + changed.qty } : i).filter((_, n) => n !== index);
    });
  }

  function setItemRemise(index, remise) {
    setCart(prev => prev.map((item, i) => i === index ? { ...item, remise } : item));
  }

  function clearCart() {
    setCart([]);
    setSelectedClient(null);
    setRemiseGlobalDH(0);
    setMontantRecu('');
    setPayType('Espèce');
  }

  // Load a saved/suspended draft into the cart
  function loadDraft(draft) {
    setCart(draft.cart || []);
    setSelectedClient(draft.clientId ? {
      id: draft.clientId,
      name: draft.clientName,
      phone: draft.clientPhone,
      ice: draft.clientICE,
      type: draft.clientType,
    } : null);
    setRemiseGlobalDH(draft.remiseGlobalDH || 0);
    setPayType(draft.payType || 'Espèce');
    setMontantRecu(draft.montantRecu || '');
  }

  const value = {
    cart, selectedClient, payType, remiseGlobalDH, montantRecu,
    setSelectedClient, setPayType, setRemiseGlobalDH, setMontantRecu,
    addToCart, removeItem, changeQty, setQty, setKind, setItemRemise, clearCart, loadDraft,
  };

  return (
    <POSCartContext.Provider value={value}>
      {children}
    </POSCartContext.Provider>
  );
}

export function usePOSCart() {
  return useContext(POSCartContext);
}
