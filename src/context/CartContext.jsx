import { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { useProducts } from '../hooks/useProducts';
import { withPrices } from '../lib/schoolLists';
import { getPrice } from '../lib/pricing';
import { variantStock } from '../lib/stock';

const CartContext = createContext(null);
const STORAGE_KEY = 'younasser_store_cart';

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// `follow`: the price is the one of today, whenever the client comes back. Not for
// the lots, sold at their own price.
function todayPrice(item, products, variants) {
  if (item.components && item.typed != null) {
    const parts = withPrices(item.components, products, variants);
    if (parts.some(p => p.unitPrice == null)) return item;
    return { ...item, price: Math.round((item.typed + parts.reduce((s, p) => s + p.quantity * p.unitPrice, 0)) * (item.ratio || 1) * 100) / 100 };
  }
  const product = item.follow && products.find(p => p.id === item.productId);
  const variant = item.variantId && variants.find(v => v.id === item.variantId);
  return product && (!item.variantId || variant) ? { ...item, ...getPrice(product, variant || null) } : item;
}

export function CartProvider({ children }) {
  const { products, variantBarcodeIndex } = useProducts();
  const [stored, setCartItems] = useState(loadCart);
  const cartItems = useMemo(() => stored.map(i => todayPrice(i, products, variantBarcodeIndex)), [stored, products, variantBarcodeIndex]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  function addToCart(product, variant = null, quantity = 1, priceOverride = null, components = null, typed = null, extra = {}) {
    // `extra`, for a school list: `kid`, `ratio` (discount of the pack), `typedLines`.
    // The contents of a pack: kept so the order takes the right items out of stock.
    const contents = components ? JSON.stringify(components) : '';
    const { price: basePrice, oldPrice } = getPrice(product, variant);
    const price = priceOverride ?? basePrice;
    setCartItems(prev => {
      const idx = prev.findIndex(i => i.productId === product.id && i.variantId === (variant?.id || null)
        && (i.kid || '') === (extra.kid || '')
        && (i.lot?.quantity || 0) === (extra.lot?.quantity || 0) && (!extra.lot || i.price === price) && (i.components ? JSON.stringify(i.components) : '') === contents);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + quantity };
        return next;
      }
      return [...prev, {
        productId: product.id,
        variantId: variant?.id || null,
        slug: product.slug,
        name: product.name,
        variantLabel: variant?.label || '',
        image: extra.lot?.image || variant?.image || product.mainImage || '',
        price,
        oldPrice,
        stock: variant ? variantStock(product, variant) : (product.totalStock ?? 0),
        qty: quantity,
        ...(priceOverride === null && { follow: true }),
        ...(extra.lot && { lot: { name: extra.lot.name, quantity: extra.lot.quantity } }), // a box: `qty` stays in pieces
        ...(components && { components, typed, ...extra }), // typed: value of the articles without a product
      }];
    });
  }

  function removeFromCart(itemIndex) {
    setCartItems(prev => prev.filter((_, i) => i !== itemIndex));
  }

  function updateQuantity(itemIndex, quantity) {
    setCartItems(prev => {
      if (quantity <= 0) return prev.filter((_, i) => i !== itemIndex);
      return prev.map((item, i) => i === itemIndex ? { ...item, qty: quantity } : item);
    });
  }

  function clearCart() {
    setCartItems([]);
  }

  const cartTotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
  const cartCount = cartItems.reduce((sum, i) => sum + (i.lot ? i.qty / i.lot.quantity : i.qty), 0);

  return (
    <CartContext.Provider value={{
      cartItems, addToCart, removeFromCart, updateQuantity, clearCart, cartTotal, cartCount,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
