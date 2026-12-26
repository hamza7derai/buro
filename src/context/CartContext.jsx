import { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { useProducts } from '../hooks/useProducts';
import { withPrices } from '../lib/schoolLists';
import { getPrice } from '../lib/pricing';
import { variantStock } from '../lib/stock';
import { DISCOUNT_CODES } from '../lib/checkoutPricing';

const CartContext = createContext(null);
const STORAGE_KEY = 'younasser_store_cart';
const DISCOUNT_KEY = 'younasser_store_discount';

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function loadDiscountCode() {
  try {
    return localStorage.getItem(DISCOUNT_KEY) || '';
  } catch {
    return '';
  }
}

// `follow`: the price is the one of today, whenever the client comes back. Not for
// the lots, sold at their own price.
function todayPrice(item, products, variants) {
  if (item.components && item.typed != null) {
    const parts = withPrices(item.components, products, variants);
    if (parts.some(p => p.unitPrice == null)) return item;
    return { ...item, price: Math.round((item.typed + parts.reduce((s, p) => s + p.quantity * p.unitPrice, 0)) * 100) / 100 };
  }
  const product = item.follow && products.find(p => p.id === item.productId);
  const variant = item.variantId && variants.find(v => v.id === item.variantId);
  return product && (!item.variantId || variant) ? { ...item, ...getPrice(product, variant || null) } : item;
}

export function CartProvider({ children }) {
  const { products, variantBarcodeIndex } = useProducts();
  const [stored, setCartItems] = useState(loadCart);
  const cartItems = useMemo(() => stored.map(i => todayPrice(i, products, variantBarcodeIndex)), [stored, products, variantBarcodeIndex]);
  const [discountCode, setDiscountCode] = useState(loadDiscountCode);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    if (discountCode) localStorage.setItem(DISCOUNT_KEY, discountCode);
    else localStorage.removeItem(DISCOUNT_KEY);
  }, [discountCode]);

  function addToCart(product, variant = null, quantity = 1, priceOverride = null, components = null, typed = null) {
    // The contents of a pack: kept so the order takes the right items out of stock.
    const contents = components ? JSON.stringify(components) : '';
    const { price: basePrice, oldPrice } = getPrice(product, variant);
    const price = priceOverride ?? basePrice;
    setCartItems(prev => {
      const idx = prev.findIndex(i => i.productId === product.id && i.variantId === (variant?.id || null)
        && (i.components ? JSON.stringify(i.components) : '') === contents);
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
        image: variant?.image || product.mainImage || '',
        price,
        oldPrice,
        stock: variant ? variantStock(product, variant) : (product.totalStock ?? 0),
        qty: quantity,
        ...(priceOverride === null && { follow: true }),
        ...(components && { components, typed }), // typed: articles without a product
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
    setDiscountCode('');
  }

  function applyDiscountCode(code) {
    const upper = code.trim().toUpperCase();
    if (!DISCOUNT_CODES[upper]) return false;
    setDiscountCode(upper);
    return true;
  }

  function removeDiscountCode() {
    setDiscountCode('');
  }

  const cartTotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
  const cartCount = cartItems.reduce((sum, i) => sum + i.qty, 0);
  const discountPercent = DISCOUNT_CODES[discountCode] || 0;
  const discountAmount = Math.round(cartTotal * discountPercent) / 100;

  return (
    <CartContext.Provider value={{
      cartItems, addToCart, removeFromCart, updateQuantity, clearCart, cartTotal, cartCount,
      discountCode, discountPercent, discountAmount, applyDiscountCode, removeDiscountCode,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
