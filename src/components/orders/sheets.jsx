import { useState } from 'react';
import { useProducts } from '../../hooks/useProducts';
import { useDelivery } from '../../hooks/useDelivery';
import { gotOf, givenOf } from '../../lib/bags';
import { deliveryFee, HOME_CITY, cleanPhone } from '../../lib/delivery';
import { isHome, moneyNow, nameOf } from '../../lib/orders';
import { formatPrice, getPrice } from '../../lib/pricing';
import { variantStock } from '../../lib/stock';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import { DoneDrawing } from '../Drawings';
import PickProduct from '../lists/PickProduct';
import Thumb from '../Thumb';
import { printPaid } from './printOrder';
import { soft, yellow } from './ui';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;

// A product, and its color when it has some.
export function PickArticle({ line, onPick, onClose }) {
  const { products, variantBarcodeIndex } = useProducts();
  const [product, setProduct] = useState(null);
  if (!product) return <PickProduct line={line && { listText: nameOf(line) }} products={products.filter(p => p.id !== line?.productId)} onClose={onClose} onPick={p => (p.hasVariants && variantBarcodeIndex.some(v => v.productId === p.id) ? setProduct(p) : onPick(p, null))} />;
  return (
    <Sheet title={product.name} onClose={onClose}>
      {variantBarcodeIndex.filter(v => v.productId === product.id && v.isActive !== false).map(v => (
        <button key={v.id} onClick={() => onPick(product, v)} className="press min-h-14 px-4 rounded-xl bg-[#F3F6FB] flex items-center gap-3 text-left text-[17px] font-extrabold">
          <span className="flex-1"><bdi>{v.label}</bdi></span><span className="text-[15px] font-bold text-[#52617A]">{variantStock(product, v)} en stock</span><span className="tabular-nums">{formatPrice(getPrice(product, v).price)}</span>
        </button>
      ))}
    </Sheet>
  );
}

export function LineSheet({ line, last, busy, onQuantity, onReplace, onDrop, onClose }) {
  const { products } = useProducts();
  const [text, setText] = useState(String(line.quantity));
  const n = parseInt(text, 10) || 0;
  const given = givenOf(line);
  const product = products.find(p => p.id === line.productId);
  return (
    <Sheet title={nameOf(line)} onClose={onClose}>
      <div className="flex items-center gap-4"><Thumb src={product?.mainImage} className="w-20 h-20" /><p className="text-[16px] font-bold text-[#52617A] leading-snug">{formatPrice(line.unitPrice)} l'unité{product && <><br />{product.totalStock ?? 0} en stock</>}{line.asked && <><br />Choisi à la place de : <bdi>{line.asked}</bdi></>}</p></div>
      <form className="flex items-end gap-3" onSubmit={e => { e.preventDefault(); if (n >= Math.max(1, given) && !busy) onQuantity(n); }}>
        <label className={`${labelCls} flex-1`}>Quantité<input inputMode="numeric" value={text} onChange={e => setText(e.target.value.replace(/\D/g, '').slice(0, 3))} className={fieldCls} /></label>
        <button disabled={busy || n < Math.max(1, given) || n === line.quantity} className={`${yellow} !min-h-[52px]`}>Enregistrer</button>
      </form>
      {!given && <button disabled={busy} onClick={onReplace} className={soft}>Remplacer par un autre</button>}
      {!given && !last && <button disabled={busy} onClick={onDrop} className="press min-h-12 text-[16px] font-extrabold text-[#B3261E]">Retirer de la commande</button>}
      {gotOf(line) > 0 && !given && <p className="text-[15px] font-bold text-[#52617A]">Il est déjà dans le carton : s'il est retiré ou remplacé, il retourne au stock.</p>}
    </Sheet>
  );
}

export function InfoSheet({ order, busy, onSave, onClose }) {
  const prices = useDelivery();
  const [name, setName] = useState(order.clientName || '');
  const [phone, setPhone] = useState(order.clientPhone || '');
  const [home, setHome] = useState(isHome(order));
  const [address, setAddress] = useState(order.addressNote || '');
  const [fee, setFee] = useState(String(order.deliveryFee || 0));
  const good = cleanPhone(phone);
  function way(next) { setHome(next); setFee(String(next ? (isHome(order) ? order.deliveryFee || 0 : deliveryFee(prices, 'home', order.city || HOME_CITY)) : 0)); }
  return (
    <Sheet title="Client et livraison" onClose={onClose}>
      <form className="contents" onSubmit={e => { e.preventDefault(); if (good && !busy) onSave({ clientName: name.trim(), clientPhone: good, deliveryMethod: home ? 'home' : 'pickup', city: home ? order.city || HOME_CITY : '', addressNote: home ? address.trim() : '', deliveryFee: home ? num(fee) : 0 }); }}>
        <label className={labelCls}>Nom<input value={name} onChange={e => setName(e.target.value)} className={fieldCls} /></label>
        <label className={labelCls}>Téléphone<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className={fieldCls} />{!good && <span className="text-[#B3261E]">Vérifiez le numéro, 10 chiffres</span>}</label>
        <div role="group" aria-label="Comment" className="grid grid-cols-2 gap-2.5">{[[true, 'Livraison'], [false, 'Au magasin']].map(([v, l]) => <button type="button" key={l} aria-pressed={home === v} onClick={() => way(v)} className={`press h-[52px] rounded-xl border-2 text-[17px] font-extrabold ${home === v ? 'bg-[#14213D] border-[#14213D] text-white' : 'border-[#C9D5E8]'}`}>{l}</button>)}</div>
        {home && <><label className={labelCls}>Adresse<textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} className={`${fieldCls} !h-auto py-3`} /></label>
          <label className={labelCls}>Prix de la livraison (DH)<input inputMode="decimal" value={fee} onChange={e => setFee(e.target.value.replace(/[^\d.,]/g, ''))} className={fieldCls} /></label></>}
        <button disabled={busy || !good || !name.trim()} className={yellow}>Enregistrer</button>
      </form>
    </Sheet>
  );
}

// The money, then what comes after: ticket and facture.
export function PaySheet({ order, busy, onPay, onInvoice, onClose }) {
  const [done, setDone] = useState(null);
  const [offText, setOffText] = useState('');
  const [gotText, setGotText] = useState('');
  const m = moneyNow(order);
  const off = Math.min(num(offText), m.goods);
  const due = Math.round((m.due - off) * 100) / 100;
  const got = num(gotText);
  const unpriced = m.given.filter(l => !l.unitPrice);
  if (done) {
    const more = done.order.status !== 'delivered';
    return (
      <Sheet title={more ? 'Payée, il reste à livrer' : 'Commande terminée'} onClose={onClose}>
        <div className="flex flex-col items-center gap-2 text-center"><DoneDrawing /><p className="text-[30px] font-black tabular-nums">{formatPrice(done.sale.total)}</p>{more && <p className="text-[16px] font-bold text-[#52617A]">La suite attend dans « En attente ».</p>}</div>
        <div className="grid grid-cols-2 gap-2.5"><button onClick={() => printPaid(done)} className={soft}>Ticket</button><button onClick={() => onInvoice(done.sale)} className={soft}>Facture</button></div>
        <button autoFocus onClick={onClose} className={yellow}>Terminé</button>
      </Sheet>
    );
  }
  return (
    <Sheet title={isHome(order) ? 'Livrée et payée' : 'Encaisser'} onClose={onClose}>
      <div className="flex flex-col gap-1.5 text-[16px] font-bold text-[#52617A] tabular-nums">
        <div className="flex justify-between"><span>{m.given.reduce((s, l) => s + l.now, 0)} articles</span><span>{formatPrice(m.goods)}</span></div>
        {m.fee > 0 && <div className="flex justify-between"><span>Livraison</span><span>{formatPrice(m.fee)}</span></div>}
        {off > 0 && <div className="flex justify-between"><span>Remise</span><span>-{formatPrice(off)}</span></div>}
      </div>
      <div className="rounded-2xl bg-[#FFF6DA] px-5 py-3.5"><p className="text-[16px] font-extrabold">Le client paie</p><p className="text-[42px] leading-tight font-black tabular-nums tracking-tight">{formatPrice(due)}</p></div>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Remise (DH)<input inputMode="decimal" value={offText} onChange={e => setOffText(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" className={fieldCls} /></label>
        <label className={labelCls}>Il donne (DH)<input inputMode="decimal" value={gotText} onChange={e => setGotText(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={String(due)} className={fieldCls} /></label>
      </div>
      {got > due && <p className="flex justify-between text-[18px] font-black"><span>À rendre</span><span className="tabular-nums">{formatPrice(got - due)}</span></p>}
      {unpriced.length > 0 && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Sans prix : <bdi>{unpriced.map(nameOf).join(', ')}</bdi></p>}
      <button disabled={busy} onClick={async () => { const r = await onPay({ expected: m.due, discount: off }); if (r) setDone(r); }} className={`${yellow} !min-h-16 !text-[19px]`}>{busy ? 'Un instant...' : `J'ai reçu ${formatPrice(due)}`}</button>
    </Sheet>
  );
}
