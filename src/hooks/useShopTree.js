import { useMemo } from 'react';
import { useCategories } from './useCategories';
import { useProducts } from './useProducts';
import { shopTree } from '../lib/shop';

// The categories as a client sees them, with their products.
export function useShopTree() {
  const { categories, loading } = useCategories();
  const { products, loading: productsLoading } = useProducts();
  const tree = useMemo(() => shopTree(categories, products), [categories, products]);
  return { tree, loading: loading || productsLoading };
}
