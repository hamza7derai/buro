import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useMyOrders } from '../../hooks/useMyOrder';
import { usePage } from '../../hooks/usePage';
import { useProducts } from '../../hooks/useProducts';
import OrderSteps, { statusText } from '../../components/store/OrderSteps';
import ProductGrid from '../../components/store/ProductGrid';
import { blueBtn, field, h1, h2, label, out, primary } from '../../components/store/ui';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { buildWhatsAppLink } from '../../lib/contact';
import { cleanPhone } from '../../lib/delivery';
import { myOrders, saveMe, whoAmI } from '../../lib/myOrders';
import { formatPrice } from '../../lib/pricing';
import { hasPrice } from '../../lib/shop';
import { variantStock } from '../../lib/stock';
import Dot from '../../components/Dot';
import InstallApp from '../../components/InstallApp';

const day = ts => (ts?.seconds ? new Date(ts.seconds * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : "Aujourd'hui");
const plural = n => `${n} article${n > 1 ? 's' : ''}`;

function Orders() {
  const [ids] = useState(myOrders);
  const { orders, loading } = useMyOrders(ids);
  const { products, variantBarcodeIndex } = useProducts();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  const toast = useToast();
  const open = orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const past = orders.filter(o => ['delivered', 'cancelled'].includes(o.status));

  function again(order) {
    let missing = 0;
    let added = 0;
    order.items.forEach(i => {
      const p = products.find(x => x.id === i.productId);
      const v = i.variantId && variantBarcodeIndex.find(x => x.id === i.variantId);
      const stock = p && (!i.variantId || v) && p.isVisible !== false && hasPrice(p) ? (v ? variantStock(p, v) : p.totalStock ?? 0) : 0;
      if (i.components || stock <= 0) { missing += 1; return; }
      addToCart(p, v || null, Math.min(i.quantity, stock));
      added += 1;
    });
    if (missing) toast(added ? `${plural(missing)} en moins, plus disponible${missing > 1 ? 's' : ''}` : "Ces articles ne sont plus disponibles", added ? 'info' : 'error');
    if (added) navigate('/panier');
  }

  if (!ids.length || (!loading && !orders.length)) return <div className="py-8 max-w-[440px] flex flex-col gap-4"><p className="text-[22px] font-black">Pas encore de commande</p><p className="text-[17px] font-semibold text-txt-2">Les commandes faites sur ce téléphone s'affichent ici.</p><Link to="/" className={primary}>Voir la boutique</Link></div>;
  return (
    <div className="flex flex-col gap-6">
      {loading && !orders.length && <Skeleton className="h-60 !rounded-[22px]" />}
      <div className="grid lg:grid-cols-2 gap-4 items-start">{open.map(o => (
        <section key={o.id} className="bg-blue-light rounded-[22px] px-[18px] pt-5 pb-[18px] flex flex-col gap-3.5">
          <Link to={`/commande/${o.id}`} className="flex items-end justify-between gap-3"><span><span className="block text-[24px] font-black leading-tight">{statusText(o)}</span><span className="block mt-0.5 text-[16px] font-bold text-txt-2">{o.orderNumber}, {plural(o.itemsCount)}</span></span><span className="text-[20px] font-black whitespace-nowrap">{formatPrice(o.total)}</span></Link>
          <OrderSteps order={o} />
          <a href={buildWhatsAppLink(`Bonjour, ma commande ${o.orderNumber} : `)} {...out} className={blueBtn}>Une question sur WhatsApp</a>
        </section>
      ))}</div>
      {past.length > 0 && <section className="max-w-[720px]"><h2 className={`${h2} mb-2`}>Terminées</h2>{past.map(o => (
        <article key={o.id} className="py-3 border-t border-bord flex items-center gap-3">
          <Link to={`/commande/${o.id}`} className="flex-1 min-w-0 min-h-11"><span className="flex items-center gap-1 text-[17px] font-extrabold">{day(o.createdAt)} <ChevronRight size={18} className="text-txt-3" /></span><span className="block text-[15px] font-semibold text-txt-2">{o.status === 'cancelled' ? 'Annulée' : `${plural(o.itemsCount)}, ${formatPrice(o.total)}`}</span></Link>
          {o.items?.some(i => !i.components) && <button onClick={() => again(o)} className="press min-h-12 px-4 rounded-[14px] bg-[#FFC107] text-[16px] font-black">Recommander</button>}
        </article>
      ))}</section>}
    </div>
  );
}

function Address() {
  const [me, setMe] = useState(whoAmI);
  const toast = useToast();
  const wrong = me.phone.trim() && !cleanPhone(me.phone);
  function save(e) {
    e.preventDefault();
    if (wrong) return;
    saveMe({ ...me, name: me.name.trim(), phone: cleanPhone(me.phone), address: me.address.trim() });
    toast('Enregistré');
  }
  const input = (key, text, props) => <label className={label}>{text}<input value={me[key]} onChange={e => setMe(m => ({ ...m, [key]: e.target.value }))} className={field} {...props} /></label>;
  return (
    <form onSubmit={save} className="max-w-[480px] flex flex-col gap-4">
      {input('name', 'Nom', { autoComplete: 'name', dir: 'auto' })}
      {input('phone', 'Téléphone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' })}
      {wrong && <p role="alert" className="-mt-2 text-[16px] font-bold text-danger">Vérifiez le numéro, 10 chiffres</p>}
      {input('address', 'Adresse', { dir: 'auto', placeholder: 'Quartier, rue, immeuble, porte' })}
      <button className={primary}>Enregistrer</button>
      <p className="text-[15px] font-semibold text-txt-2">Gardé sur ce téléphone seulement, pour remplir votre prochaine commande.</p>
    </form>
  );
}

const TABS = [['commandes', 'Commandes'], ['favoris', 'Favoris'], ['adresse', 'Adresse']];
export default function Profil() {
  usePage('Mon espace');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('vue')) ? params.get('vue') : 'commandes';
  const { favorites } = useFavorites();
  const { products } = useProducts();
  const favs = products.filter(p => favorites.includes(p.id) && p.isVisible !== false);
  return (
    <div className="px-4 lg:px-0 pt-[18px] lg:pt-8 flex flex-col gap-6">
      <h1 className={h1}>Mon espace<Dot /></h1>
      <div role="group" aria-label="Mon espace" className="grid grid-cols-3 gap-2 lg:max-w-[480px]">{TABS.map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setParams({ vue: k }, { replace: true })} className={`press h-12 px-1 rounded-full text-[16px] font-extrabold ${tab === k ? 'bg-[#14213D] text-white' : 'bg-blue-light'}`}>{l}</button>)}</div>
      {tab === 'commandes' && <Orders />}
      {tab === 'favoris' && (favs.length ? <ProductGrid products={favs} /> : <p className="py-8 text-[17px] font-bold text-txt-2">Touchez le cœur d'un article pour le garder ici.</p>)}
      {tab === 'adresse' && <Address />}
      <InstallApp className="press max-w-[480px] min-h-14 rounded-[18px] border border-bord px-4 py-3 flex items-center gap-3.5 text-left text-[17px] font-extrabold"><span>Mettre younasser sur ce téléphone<span className="block text-[15px] font-semibold text-txt-2">L'icône à côté de vos autres applications. Gratuit.</span></span></InstallApp>
    </div>
  );
}
