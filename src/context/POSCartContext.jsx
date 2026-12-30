import { createContext, useContext, useState, useEffect } from 'react';
import { tierPrice } from '../lib/services';
import { scanPiece } from '../lib/compose';

const STORAGE_KEY = 'younasser_pos_cart';
const POSCartContext = createContext(null);

// kind: 'sale', 'return' (client gives it back) or 'brought' (a shop owner
// supplies it). The last two count as minus.
export const signOf = i => (i.kind === 'return' || i.kind === 'brought' ? -1 : 1);

// A box and a single unit of the same product are two separate lines.
// So are two services with a different note.
export const lineKey = i => `${i.serviceId || i.productId || `pack:${i.packId}`}|${i.variantId || ''}|${i.units || 1}|${i.kind || 'sale'}|${i.note || ''}`;

// A service costs less by quantity, unless its price was typed by hand.
function priced(i) {
  if (!i.tiers) return i;
  const usual = tierPrice(i.tiers, i.qty);
  if (i.priceTyped) return { ...i, usualPrice: usual, oldPrice: i.priceSell < usual ? usual : null };
  return { ...i, usualPrice: usual, priceSell: usual, oldPrice: null };
}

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
  // A sale already made, opened again: { sale, items }. It stays with the cart,
  // so leaving the page never turns it into a second sale.
  const [editing, setEditing] = useState(saved?.editing || null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      cart, selectedClient, payType, remiseGlobalDH, montantRecu, editing,
    }));
  }, [cart, selectedClient, payType, remiseGlobalDH, montantRecu, editing]);

  // `item.piece`: { i, n }, one of the books that are sold together was scanned.
  function addToCart({ piece, ...item }) {
    setCart(prev => {
      const key = lineKey(item);
      const existing = prev.find(c => lineKey(c) === key);
      if (existing) {
        return prev.map(c =>
          lineKey(c) === key
            ? priced(piece ? { ...c, ...scanPiece(c, piece.i, piece.n) } : { ...c, qty: c.qty + 1 })
            : c
        );
      }
      return [...prev, priced({ usualPrice: item.priceSell, usualOld: item.oldPrice || null, ...item, qty: 1, remise: 0, ...(piece && scanPiece({ qty: 0 }, piece.i, piece.n)) })];
    });
  }

  function removeItem(index) {
    setCart(prev => prev.filter((_, i) => i !== index));
  }

  function changeQty(index, delta) {
    setCart(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], qty: updated[index].qty + delta, got: null };
      if (updated[index].qty <= 0) updated.splice(index, 1);
      else updated[index] = priced(updated[index]);
      return updated;
    });
  }

  function setQty(key, qty) {
    setCart(prev => prev.map(i => lineKey(i) === key ? priced({ ...i, qty, got: null }) : i));
  }

  // For this line only. `price` null = the usual one.
  function editLine(index, { price, note }) {
    setCart(prev => {
      const old = prev[index];
      const usual = old.usualPrice ?? old.priceSell;
      const top = old.usualOld || usual;
      const changed = priced({
        ...old, note: old.serviceId ? note : '', priceTyped: price !== null,
        priceSell: price ?? usual, oldPrice: price === null ? old.usualOld || null : price < top ? top : null,
      });
      const twin = prev.findIndex((i, n) => n !== index && lineKey(i) === lineKey(changed));
      const list = prev.map((i, n) => (n === index ? (twin < 0 ? changed : priced({ ...changed, qty: changed.qty + prev[twin].qty, got: null })) : i));
      return twin < 0 ? list : list.filter((_, n) => n !== twin);
    });
  }

  // Another size of spirale in the pack: `at` = which article inside.
  function setInside(index, at, productId) {
    setCart(prev => prev.map((i, n) => (n === index ? { ...i, components: i.components.map((c, k) => (k === at ? { ...c, productId } : c)) } : i)));
  }

  // The books scanned one by one become packs; what is left over stays.
  function makePack({ ids, qty }, pack) {
    setCart(prev => {
      const rest = prev.map(i => (ids.includes(i.productId) && (i.units || 1) === 1 && (i.kind || 'sale') === 'sale' && !i.priceTyped && !i.made ? { ...i, qty: i.qty - qty } : i)).filter(i => i.qty > 0);
      const at = rest.findIndex(i => lineKey(i) === lineKey(pack));
      return at >= 0 ? rest.map((i, n) => (n === at ? { ...i, qty: i.qty + qty } : i)) : [...rest, { usualPrice: pack.priceSell, usualOld: pack.oldPrice || null, ...pack, qty, remise: 0 }];
    });
  }

  function setKind(index, kind) {
    setCart(prev => {
      const changed = { ...prev[index], kind };
      const twin = prev.findIndex((i, n) => n !== index && lineKey(i) === lineKey(changed));
      if (twin < 0) return prev.map((i, n) => n === index ? changed : i);
      return prev.map((i, n) => n === twin ? { ...i, qty: i.qty + changed.qty, got: null } : i).filter((_, n) => n !== index);
    });
  }

  function setItemRemise(index, remise) {
    setCart(prev => prev.map((item, i) => i === index ? { ...item, remise } : item));
  }

  function clearCart() {
    setCart([]);
    setEditing(null);
    setSelectedClient(null);
    setRemiseGlobalDH(0);
    setMontantRecu('');
    setPayType('Espèce');
  }

  // Load a saved/suspended draft into the cart
  function loadDraft(draft) {
    setEditing(draft.editing || null);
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
    cart, selectedClient, payType, remiseGlobalDH, montantRecu, editing,
    setSelectedClient, setPayType, setRemiseGlobalDH, setMontantRecu,
    addToCart, removeItem, changeQty, setQty, setKind, setInside, makePack, editLine, setItemRemise, clearCart, loadDraft,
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
