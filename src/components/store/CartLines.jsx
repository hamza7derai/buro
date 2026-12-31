import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useProducts } from '../../hooks/useProducts';
import { formatPrice } from '../../lib/pricing';
import { variantStock } from '../../lib/stock';
import ListLines from '../ListLines';
import { Picture, Stepper } from './ui';

export const KIDS = { fille: 'Fille', garcon: 'Garçon' };
export const isList = item => !!item.components && !item.story;

export default function CartLines() {
  const { cartItems, updateQuantity, removeFromCart } = useCart();
  const { products, variantBarcodeIndex } = useProducts();
  return cartItems.map((item, i) => {
    const list = isList(item);
    const product = products.find(p => p.id === item.productId);
    const variant = item.variantId && variantBarcodeIndex.find(v => v.id === item.variantId);
    // A pack of stories: as many as the title we have the least of.
    const stock = item.story ? Math.max(0, Math.min(...item.components.map(c => products.find(p => p.id === c.productId)?.totalStock ?? 0))) : product ? (variant ? variantStock(product, variant) : product.totalStock ?? 0) : item.stock || 0;
    const short = !list && products.length > 0 && stock < item.qty;
    const sub = item.story ? `${item.components.length} livres` : list ? KIDS[item.kid] : [item.lot?.name, item.variantLabel].filter(Boolean).join(', ');
    const box = item.lot?.quantity || 1; // a box is added or taken out whole
    return (
      <article key={`${item.productId}-${item.variantId}-${i}`} className="py-4 border-b border-bord flex gap-3.5">
        <Picture src={item.image || (list ? `${import.meta.env.BASE_URL}images/liste.webp` : '')} book={!!product?.isManuel} className="w-[84px] h-[84px]" />
        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          <div><Link to={item.story ? `/histoires/${item.productId}` : list ? `/packs/${item.slug || item.productId}` : `/produit/${product?.path || item.slug || item.productId}`} className="block text-[17px] font-extrabold leading-snug"><bdi>{item.name}</bdi></Link>{sub && <p className="text-[15px] font-semibold text-txt-2"><bdi>{sub}</bdi></p>}{short && <p className="text-[15px] font-extrabold text-danger">{stock > 0 ? `Il en reste ${stock}${box > 1 ? ' pièces' : ''}` : 'Épuisé'}</p>}{list && <ListLines item={item} />}</div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            {list ? (item.qty > 1 ? <Stepper small value={item.qty} onChange={n => updateQuantity(i, n)} name={item.name} /> : <button onClick={() => removeFromCart(i)} className="min-h-11 text-[16px] font-extrabold text-danger">Retirer</button>)
              : <div className="flex items-center gap-2"><Stepper small value={item.qty / box} min={0} max={Math.max(item.qty / box, Math.floor(stock / box))} onChange={n => updateQuantity(i, n * box)} name={item.name} /></div>}
            <span className="ml-auto text-[19px] font-black whitespace-nowrap">{formatPrice(item.price * item.qty)}</span>
          </div>
        </div>
      </article>
    );
  });
}
