import ProductCard from './ProductCard';
import { Skeleton } from '../Skeleton';

const grid = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-6 lg:gap-x-4 lg:gap-y-8';
export default function ProductGrid({ products, className = grid, cardClass }) {
  return <div className={className}>{products.map((p, i) => <ProductCard key={p.id} product={p} className={cardClass?.(i) || ''} />)}</div>;
}

export function GridSkeleton({ count = 8, className = grid }) {
  return (
    <div className={className} aria-label="Chargement">
      {Array.from({ length: count }, (_, i) => <div key={i} className="flex flex-col gap-2.5"><Skeleton className="aspect-square !rounded-[18px]" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-6 w-1/2" /></div>)}
    </div>
  );
}
