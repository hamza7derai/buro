import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { MapPin } from 'lucide-react';
import { db } from '../../firebase';
import { useCart } from '../../context/CartContext';
import { useDelivery } from '../../hooks/useDelivery';
import { usePage } from '../../hooks/usePage';
import CartLines, { isList, KIDS } from '../../components/store/CartLines';
import { field, h1, h2, label, note, out, primary } from '../../components/store/ui';
import { useToast } from '../../components/Toast';
import Hours from '../../components/store/Hours';
import { buildWhatsAppLink, STORE_ADDRESS, STORE_MAP_URL } from '../../lib/contact';
import { CITIES, cleanPhone, deliveryFee, HOME_CITY, OTHER } from '../../lib/delivery';
import { rememberOrder, saveMe, whoAmI } from '../../lib/myOrders';
import { formatPrice } from '../../lib/pricing';
import { EmptyCart } from './Panier';
import Dot from '../../components/Dot';

export default function Checkout() {
  const { cartItems, cartTotal, cartCount, clearCart } = useCart();
  const prices = useDelivery();
  const navigate = useNavigate();
  const toast = useToast();
  const [me, setMe] = useState(whoAmI);
  const [home, setHome] = useState(true);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const formRef = useRef(null);
  usePage('Commander', { bar: cartItems.length > 0 });

  if (!cartItems.length && !busy) return <EmptyCart />;
  const set = data => { setMe(m => ({ ...m, ...data })); setErrors({}); };
  // School lists are for schools of Marrakech: delivered there, or taken at the shop.
  const lists = cartItems.some(isList);
  const chooseCity = home && prices.cities && !lists;
  const city = chooseCity && (CITIES.includes(me.city) || me.city === OTHER) ? me.city : HOME_CITY;
  const near = city === HOME_CITY;
  const fee = deliveryFee(prices, home ? 'home' : 'pickup', city);
  const total = Math.round((cartTotal + fee) * 100) / 100;

  function locate() {
    if (me.gps) { set({ gps: null }); return; }
    if (!navigator.geolocation) { toast('Votre téléphone ne donne pas la position', 'error'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      p => { set({ gps: { lat: p.coords.latitude, lng: p.coords.longitude } }); setLocating(false); },
      () => { setLocating(false); toast("La position n'est pas partagée. Écrivez l'adresse.", 'error'); }, { timeout: 10000 });
  }

  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const phone = cleanPhone(me.phone);
    const wrong = {
      ...(me.name.trim().length < 2 && { name: 'Écrivez votre nom' }),
      ...(!phone && { phone: 'Vérifiez le numéro, 10 chiffres' }),
      ...(home && city === OTHER && me.town.trim().length < 2 && { town: 'Écrivez la ville' }),
      ...(home && !(near && me.gps) && me.address.trim().length < 5 && { address: near ? "Écrivez l'adresse, ou ajoutez votre position" : "Écrivez l'adresse" }),
    };
    if (Object.keys(wrong).length) { setErrors(wrong); setTimeout(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus(), 0); return; }
    if (!navigator.onLine) { toast("Pas d'internet. Réessayez dans un moment.", 'error'); return; }
    setBusy(true);
    try {
      const ref = doc(collection(db, 'orders'));
      await setDoc(ref, {
        orderNumber: `CMD-${Date.now().toString().slice(-6)}`,
        clientName: me.name.trim(), clientPhone: phone,
        deliveryMethod: home ? 'home' : 'pickup', deliveryFee: fee, city: home ? (city === OTHER ? me.town.trim() : city) : '',
        addressNote: home ? me.address.trim() : '', gpsCoords: home && near ? me.gps || null : null,
        paymentMethod: 'cod', discountAmount: 0, itemsCount: cartCount, subtotal: cartTotal, total,
        items: cartItems.map(i => ({
          productId: i.productId, variantId: i.variantId || null, name: i.name, variantLabel: i.variantLabel || KIDS[i.kid] || '', image: i.image || '',
          quantity: i.qty, unitPrice: i.price, totalPrice: Math.round(i.price * i.qty * 100) / 100,
          ...(i.story && { story: true }),
          ...(i.components && { components: i.components, typedLines: i.typedLines || [], leftOut: i.leftOut || [], ratio: i.ratio || 1, lines: i.lines || i.components.length }),
        })),
        status: 'pending', source: 'store', createdAt: serverTimestamp(),
      });
      saveMe({ ...me, phone, name: me.name.trim() });
      rememberOrder(ref.id);
      navigate(`/commande/${ref.id}`, { replace: true, state: { fresh: true } });
      clearCart();
    } catch (err) {
      console.error(err);
      toast("La commande n'est pas partie. Réessayez, ou appelez-nous.", 'error');
      setBusy(false);
    }
  }

  const way = (on, title, sub, pick) => <button type="button" aria-pressed={on} onClick={() => { pick(); setErrors({}); }} className={`press min-h-[84px] px-3.5 py-3 rounded-[18px] border-[2.5px] text-left ${on ? 'border-blue bg-blue-light' : 'border-[#C9D5E8]'}`}><span className="block text-[18px] font-black leading-tight">{title}</span><span className="block text-[15px] font-bold text-txt-2">{sub}</span></button>;
  const input = (key, text, props = {}) => (
    <label className={label}>{text}
      <input aria-label={text} value={me[key]} onChange={e => set({ [key]: e.target.value })} aria-invalid={!!errors[key]} className={`${field} ${errors[key] ? '!border-danger' : ''}`} {...props} />
      {errors[key] && <span role="alert" className="text-danger">{errors[key]}</span>}
    </label>
  );
  return (
    <div className="px-4 lg:px-0 pt-5 lg:pt-8 pb-8 lg:pb-0 grid lg:grid-cols-[1fr_430px] gap-8 lg:gap-16 items-start">
      <div className="hidden lg:block min-w-0"><h1 className={h1}>Commander<Dot /></h1><CartLines /></div>
      <form ref={formRef} onSubmit={send} noValidate className="min-w-0 flex flex-col gap-7">
        <section className="flex flex-col gap-3">
          <h2 className={h2}>Livraison ou retrait</h2>
          <div role="group" aria-label="Livraison ou retrait" className="grid grid-cols-2 gap-2.5">
            {way(home, 'Livraison', prices.cities && !lists ? 'Partout au Maroc' : `Marrakech, ${prices.home} DH`, () => setHome(true))}
            {way(!home, 'Au magasin', 'Gratuit', () => setHome(false))}
          </div>
          {home && lists && prices.cities && <p className={note}>Les listes scolaires sont livrées à Marrakech seulement.</p>}
        </section>
        <section className="flex flex-col gap-3.5">
          <h2 className={h2}>Vos coordonnées</h2>
          {input('name', 'Nom', { autoComplete: 'name', dir: 'auto' })}
          {input('phone', 'Téléphone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '06 12 34 56 78' })}
          {chooseCity && <label className={label}>Ville<select value={city} onChange={e => set({ city: e.target.value })} aria-label="Ville" className={`${field} !font-extrabold`}><option>{HOME_CITY}</option>{CITIES.map(c => <option key={c}>{c}</option>)}<option>{OTHER}</option></select></label>}
          {home && city === OTHER && input('town', 'Nom de la ville', { dir: 'auto' })}
          {home ? (
            <>
              <p className={note}>{near ? 'Commandez tôt : on livre le jour même si tout est en stock.' : 'Par transporteur, après notre appel.'}</p>
              <label className={label}>Adresse
                <textarea aria-label="Adresse" rows={2} dir="auto" value={me.address} onChange={e => set({ address: e.target.value })} aria-invalid={!!errors.address} placeholder="Quartier, rue, immeuble, porte" className={`${field} !h-auto py-3.5 leading-snug ${errors.address ? '!border-danger' : ''}`} />
                {errors.address && <span role="alert" className="text-danger">{errors.address}</span>}
              </label>
              {near && <button type="button" disabled={locating} onClick={locate} aria-pressed={!!me.gps} className="press min-h-[54px] rounded-2xl bg-blue-light text-blue text-[17px] font-black flex items-center justify-center gap-2.5"><MapPin size={22} />{locating ? 'Un instant...' : me.gps ? 'Position ajoutée, toucher pour enlever' : 'Ajouter ma position'}</button>}
              {!prices.cities && <p className="text-[16px] font-bold text-txt-2">Vous êtes dans une autre ville ? <a href={buildWhatsAppLink('Bonjour, je voudrais commander depuis une autre ville : ')} {...out} className="text-blue font-extrabold underline underline-offset-4">Écrivez-nous</a></p>}
            </>
          ) : (
            <>
              <p className="bg-surface-2 rounded-2xl p-4 text-[16px] font-bold leading-relaxed">{STORE_ADDRESS}<br /><Hours /><a href={STORE_MAP_URL} {...out} className="text-blue font-extrabold underline underline-offset-4">Itinéraire</a></p>
              <p className={note}>On vous appelle quand c'est prêt.{lists && ' Après le paiement, on couvre vos livres gratuitement.'}</p>
            </>
          )}
        </section>
        <section className="border-t border-bord pt-5 flex flex-col gap-3.5">
          <dl className="flex flex-col gap-1.5 text-[17px] font-bold">
            <div className="flex justify-between"><dt>Articles</dt><dd>{formatPrice(cartTotal)}</dd></div>
            <div className="flex justify-between"><dt>{home ? 'Livraison' : 'Retrait'}</dt><dd>{fee ? formatPrice(fee) : 'Gratuit'}</dd></div>
            <div className="pt-1.5 flex justify-between items-end"><dt className="text-[19px] font-black">Total</dt><dd aria-live="polite" className="text-[30px] font-black leading-tight tracking-tight">{formatPrice(total)}</dd></div>
          </dl>
          <p className="text-[16px] font-bold text-txt-2">{home ? 'Vous payez en espèces quand vous recevez la commande.' : 'Vous payez en espèces au magasin.'} On vous appelle pour confirmer.</p>
          <button disabled={busy} className={primary}>{busy ? 'Un instant...' : 'Envoyer la commande'}</button>
        </section>
      </form>
    </div>
  );
}
