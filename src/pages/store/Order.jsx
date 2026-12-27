import { Link, useLocation, useParams } from 'react-router-dom';
import { useMyOrders } from '../../hooks/useMyOrder';
import { usePage } from '../../hooks/usePage';
import OrderSteps, { statusText } from '../../components/store/OrderSteps';
import { h2, lineBtn, note, out, Picture, primary } from '../../components/store/ui';
import ListLines from '../../components/ListLines';
import { Skeleton } from '../../components/Skeleton';
import { buildWhatsAppLink } from '../../lib/contact';
import { formatPrice } from '../../lib/pricing';

// Right after ordering, and later to follow the order.
export default function Order() {
  const { id } = useParams();
  const { state } = useLocation();
  const { orders: [order], loading } = useMyOrders([id]);
  usePage('Ma commande');
  if (loading) return <div className="px-4 pt-8 flex flex-col gap-4"><Skeleton className="h-20" /><Skeleton className="h-48" /></div>;
  if (!order) return <div className="px-4 py-16 flex flex-col items-center gap-5 text-center"><p className="text-[24px] font-black">Commande introuvable</p><Link to="/profil" className={primary}>Mon espace</Link></div>;
  const pickup = order.deliveryMethod === 'pickup';
  const hasBooks = order.items?.some(i => i.components && !i.story);
  return (
    <div className="px-5 lg:px-0 pt-7 lg:pt-10 grid lg:grid-cols-2 gap-8 lg:gap-16 max-w-[1000px] mx-auto items-start">
      <div className="flex flex-col gap-6">
        {state?.fresh && order.status === 'pending'
          ? <div><span className="dot-grow w-[76px] h-[76px] rounded-full bg-[#FFC107] grid place-items-center"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12l5 5L20 6" /></svg></span><h2 className="mt-5 text-[34px] font-black leading-[1.1] tracking-tight">Merci, on a reçu votre commande</h2><p className="mt-3 text-[18px] font-semibold text-txt-2">On vous appelle au <b className="font-black text-txt-1 whitespace-nowrap">{order.clientPhone.replace(/(\d\d)(?=\d)/g, '$1 ')}</b> pour confirmer.</p></div>
          : <h2 className="text-[30px] font-black leading-tight">{statusText(order)}</h2>}
        <div className="bg-blue-light rounded-[20px] p-[18px] flex justify-between gap-3"><div><p className="text-[15px] font-bold text-txt-2">Numéro</p><p className="text-[21px] font-black">{order.orderNumber}</p></div><div className="text-right"><p className="text-[15px] font-bold text-txt-2">{['cancelled', 'delivered'].includes(order.status) ? 'Total' : 'À payer'}</p><p className="text-[21px] font-black whitespace-nowrap">{formatPrice(order.total)}</p></div></div>
        <OrderSteps order={order} />
        {pickup && hasBooks && !['cancelled', 'delivered'].includes(order.status) && <p className={note}>Au magasin, après le paiement, on couvre vos livres gratuitement.</p>}
        <div className="flex flex-col gap-2.5"><a href={buildWhatsAppLink(`Bonjour, ma commande ${order.orderNumber} : `)} {...out} className={lineBtn}>Écrire sur WhatsApp</a><Link to="/" className={primary}>Retour à la boutique</Link></div>
      </div>
      <section>
        <h2 className={`${h2} mb-2`}>Articles</h2>
        <ul>{(order.items || []).map((i, n) => <li key={n} className="py-3 border-t border-bord flex items-start gap-3"><Picture src={i.image || (i.components && !i.story ? `${import.meta.env.BASE_URL}images/liste.webp` : '')} className="w-14 h-14" /><span className="flex-1 min-w-0"><span className="block text-[16px] font-extrabold leading-snug"><bdi>{[i.name, i.variantLabel].filter(Boolean).join(', ')}</bdi></span><span className="block text-[15px] font-semibold text-txt-2">{i.components ? (i.quantity > 1 ? `${i.quantity} fois` : '') : `Quantité ${i.quantity}`}</span>{i.components && <ListLines item={i} />}</span><span className="text-[17px] font-black whitespace-nowrap">{formatPrice(i.totalPrice)}</span></li>)}</ul>
        <div className="py-3 border-t border-bord flex justify-between text-[17px] font-bold"><span>{pickup ? 'Retrait au magasin' : `Livraison${order.city ? `, ${order.city}` : ''}`}</span><span>{order.deliveryFee ? formatPrice(order.deliveryFee) : 'Gratuit'}</span></div>
      </section>
    </div>
  );
}
