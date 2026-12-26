import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { usePage } from '../../hooks/usePage';
import { bar, h1, primary } from '../../components/store/ui';
import CartLines from '../../components/store/CartLines';
import { formatPrice } from '../../lib/pricing';
import Dot from '../../components/Dot';

export function EmptyCart() {
  return <div className="px-4 py-14 max-w-[440px] mx-auto flex flex-col gap-5 text-center"><p className="text-[26px] font-black">Votre panier est vide</p><Link to="/" className={primary}>Voir la boutique</Link></div>;
}

export default function Panier() {
  const { cartItems, cartTotal } = useCart();
  usePage('Mon panier', { bar: cartItems.length > 0 });
  if (!cartItems.length) return <EmptyCart />;
  return (
    <>
      <div className="min-h-[55vh] px-4 lg:px-0 pt-1 lg:pt-8 grid lg:grid-cols-[1fr_360px] gap-7 lg:gap-16 items-start">
        <div className="min-w-0"><h1 className={h1}>Mon panier<Dot /></h1><CartLines /></div>
        <aside className="hidden lg:flex flex-col gap-3 bg-blue-light rounded-[22px] p-6 lg:mt-3"><span className="text-[17px] font-bold">Total sans livraison</span><span className="text-[38px] font-black leading-tight tracking-tight">{formatPrice(cartTotal)}</span><Link to="/checkout" className={primary}>Commander</Link></aside>
      </div>
      <div className={`${bar} lg:hidden flex flex-col gap-3`}><div className="flex items-end justify-between gap-3"><span className="text-[17px] font-bold">Total sans livraison</span><span aria-live="polite" className="text-[28px] font-black leading-tight whitespace-nowrap">{formatPrice(cartTotal)}</span></div><Link to="/checkout" className={primary}>Commander</Link></div>
    </>
  );
}
