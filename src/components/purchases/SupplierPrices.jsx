import { Link } from 'react-router-dom';
import { useProducts } from '../../hooks/useProducts';
import { useSuppliers } from '../../hooks/useSuppliers';
import { offersOf, ownerOf } from '../../lib/purchases';
import { formatPrice } from '../../lib/pricing';

// On a product: who brings it and at what price, the cheapest first. Admin only.
export default function SupplierPrices({ product }) {
  const { costs } = useProducts();
  const { suppliers } = useSuppliers();
  const offers = offersOf(costs[product.id], suppliers);
  const owner = ownerOf(product, suppliers);
  if (!offers.length && !owner) return null;
  const rows = owner && !offers.some(o => o.supplierId === owner.id) ? [{ supplierId: owner.id, supplier: owner, cost: 0 }, ...offers] : offers;
  return (
    <section>
      <h3 className="text-[17px] font-black mb-1">Fournisseurs</h3>
      {rows.map((o, i) => (
        <Link key={o.supplierId} to={`/admin/achats/fournisseurs/${o.supplierId}`} className="press min-h-14 py-2 flex items-center gap-3 border-t border-[#E4EAF4]">
          <span className="flex-1 min-w-0">
            <span className="block text-[16px] font-extrabold"><bdi>{o.supplier.name}</bdi></span>
            <span className="block text-[14px] font-bold text-[#52617A]">{[owner?.id === o.supplierId && 'Fournisseur principal', o.cost > 0 ? `${formatPrice(o.listPrice)} moins ${String(o.discount).replace('.', ',')}%` : 'Prix pas encore connu'].filter(Boolean).join(' · ')}</span>
          </span>
          {o.cost > 0 && <span className={`text-[17px] font-black tabular-nums ${rows.length > 1 && o.cost === offers[0].cost && i <= 1 ? 'text-[#1B6B3A]' : ''}`}>{formatPrice(o.cost)}</span>}
        </Link>
      ))}
    </section>
  );
}
