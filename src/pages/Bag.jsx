import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MessageCircle, Plus, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBag, useBagActions } from '../hooks/useBags';
import { useProducts } from '../hooks/useProducts';
import { printTotal } from '../components/bags/printBag';
import InvoiceSheet from '../components/invoices/InvoiceSheet';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { DoneDrawing } from '../components/Drawings';
import PickProduct from '../components/lists/PickProduct';
import ScanButton from '../components/ScanButton';
import Thumb from '../components/Thumb';
import PromoTag from '../components/PromoTag';
import { useToast } from '../components/Toast';
import { bagCode, bagState, givenOf, gotOf, handoverMoney, missingOf, missingParts, newLine, toGive, totalOf, unpricedOf, whatsappTo } from '../lib/bags';
import { waitingPieces } from '../lib/compose';
import { beep } from '../lib/beep';
import { DESKS, getDesk, saveDesk } from '../lib/desk';
import { formatPrice, getPrice } from '../lib/pricing';
import { printTickets } from '../lib/printTickets';
import { shortGrade } from '../lib/schoolLists';
import Loading from '../components/Loading';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const keyOf = l => l.productId || l.name;
const WHY = {
  used: 'Ce numéro est déjà sur un autre sac. Vérifiez le ticket.', gone: 'Cette préparation a été annulée', sold: "Effacez d'abord sa vente dans Ventes", changed: 'La liste vient de changer sur un autre poste, réessayez',
  money: 'Le montant ne correspond pas', given: 'Le parent a déjà pris des articles', nothing: '',
};

function Row({ line, products, locked, busy, onFill, onEmpty, onOpen }) {
  const missing = missingOf(line);
  const given = givenOf(line) >= line.quantity;
  const parts = line.parts?.length && missing && line.parts.some(id => line.partsGot?.[id]) ? missingParts(line).map(id => products.find(p => p.id === id)?.name || 'un livre') : missing ? waitingPieces(products.find(p => p.id === line.productId), line) : [];
  const image = products.find(p => p.id === line.productId)?.mainImage;
  return (
    <li className={`rounded-2xl p-3 flex items-center gap-3 ${missing ? 'bg-white' : 'bg-[#E3F1E7]'}`}>
      <Thumb src={image} className="w-12 h-12 shrink-0" />
      <button disabled={locked || given} onClick={onOpen} className="flex-1 min-w-0 min-h-11 text-left">
        <span className="block text-[17px] font-extrabold leading-snug"><bdi>{line.name}</bdi></span>
        {line.listText && line.listText !== line.name && <span className="block text-[14px] font-bold text-[#52617A] leading-snug"><bdi>{line.listText}</bdi></span>}
        {parts.length > 0 && <span className="block text-[14px] font-extrabold text-[#A33B00]">Manque : <bdi>{parts.join(', ')}</bdi></span>}
        {given && <span className="block text-[14px] font-extrabold text-[#1B6B3A]">Pris par le parent</span>}
        {line.oldPrice > line.unitPrice && !given && <PromoTag price={line.unitPrice} oldPrice={line.oldPrice} />}
        {!line.unitPrice && !given && <span className="block text-[14px] font-extrabold text-[#A33B00]">Sans prix</span>}
      </button>
      <span className="text-[20px] font-black tabular-nums shrink-0">{line.quantity > 1 ? `${gotOf(line)}/${line.quantity}` : ''}</span>
      {!locked && !given && (
        <button disabled={busy} onClick={missing ? onFill : onEmpty} aria-label={missing ? `${line.name} est dans le sac` : `Retirer ${line.name} du sac`} aria-pressed={!missing} className={`press w-12 h-12 shrink-0 rounded-xl grid place-items-center ${missing ? 'border-2 border-[#C9D5E8] text-[#C9D5E8]' : 'bg-[#1B6B3A] text-white'}`}><Check size={26} strokeWidth={3} /></button>
      )}
    </li>
  );
}

function EditLine({ line, normal, onSave, onRemove, onChangeProduct, onClose }) {
  const [quantity, setQuantity] = useState(String(line.quantity));
  const [price, setPrice] = useState(String(line.unitPrice || ''));
  const n = parseInt(quantity, 10) || 0;
  const min = Math.max(1, givenOf(line));
  return (
    <Sheet title={line.name} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>Quantité<input inputMode="numeric" value={quantity} onChange={e => setQuantity(e.target.value.replace(/\D/g, '').slice(0, 3))} className={fieldCls} /></label>
        <label className={labelCls}>Prix (DH)<input inputMode="decimal" disabled={givenOf(line) > 0} value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.,]/g, ''))} className={fieldCls} /></label>
      </div>
      {normal > 0 && num(price) !== normal && <p className="text-[16px] font-bold text-[#52617A]">Prix du produit : {formatPrice(normal)}. Le prix que vous tapez reste fixe pour ce sac.</p>}
      <button disabled={n < min} onClick={() => onSave({ quantity: n, unitPrice: num(price) })} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-50">Enregistrer</button>
      {!givenOf(line) && <>
        <button onClick={onChangeProduct} className="press h-12 rounded-xl border border-[#C9D5E8] text-[16px] font-extrabold">Mettre un autre produit</button>
        <button onClick={onRemove} className="press h-11 text-[16px] font-extrabold text-[#B3261E]">Enlever de la liste</button>
      </>}
    </Sheet>
  );
}

// What was written on the paper ticket. Only the number is required; the name and
// phone are there to find the bag without it.
function CloseBag({ bag, busy, onSave, onClose }) {
  const [number, setNumber] = useState(bag.number ? bagCode(bag.number) : '');
  const [name, setName] = useState(bag.name || '');
  const [phone, setPhone] = useState(bag.phone || '');
  const [advance, setAdvance] = useState('');
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const unpriced = unpricedOf(bag);
  const first = !bag.paid;
  const n = parseInt(number, 10) || 0;
  // Enter goes to the next field, and prints from the last one.
  function next(e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    const fields = [...e.currentTarget.querySelectorAll('input')];
    const after = fields[fields.indexOf(e.target) + 1];
    if (after) { e.preventDefault(); after.focus(); }
  }
  const rest = totalOf(bag) - (bag.paid || 0) - (first ? num(advance) : 0);
  return (
    <Sheet title="Ce qui est sur le ticket" onClose={onClose}>
      {missing.length > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Manque : <bdi>{missing.map(l => l.name).join(', ')}</bdi></p>}
      {unpriced.length > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Sans prix, le total est trop bas : <bdi>{unpriced.map(l => l.name).join(', ')}</bdi></p>}
      <form className="contents" onKeyDown={next} onSubmit={e => { e.preventDefault(); if (!busy && n) onSave({ number: n, name: name.trim(), phone: phone.trim() }, first ? num(advance) : 0); }}>
        <label className={labelCls}>Numéro<input autoFocus inputMode="numeric" value={number} onChange={e => setNumber(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0001" className="h-[68px] w-full rounded-xl border-2 border-[#0D47A1] px-5 text-[36px] font-black tabular-nums text-[#14213D] placeholder:text-[#C9D5E8] outline-none" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Téléphone<input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}>Nom<input value={name} onChange={e => setName(e.target.value)} className={fieldCls} /></label>
        </div>
        {first ? <label className={labelCls}>Avance (DH)<input inputMode="decimal" value={advance} onChange={e => setAdvance(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" className={fieldCls} /></label>
          : <p className="text-[16px] font-bold text-[#52617A]">Avance déjà enregistrée : {formatPrice(bag.paid)}</p>}
        <div className="bg-[#F3F6FB] rounded-2xl px-5 py-4 flex items-baseline justify-between gap-3"><span className="text-[16px] font-bold text-[#52617A]">{rest < 0 ? 'À rendre' : 'Reste à payer'}</span><span className="text-[30px] font-black tabular-nums">{formatPrice(Math.abs(rest))}</span></div>
        <button disabled={busy || !n} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50"><Printer size={22} /> Imprimer le total</button>
      </form>
    </Sheet>
  );
}

function HandOver({ bag, onDone, onClose, handOver }) {
  const { isManager } = useAuth();
  const toast = useToast();
  const [desk, setDesk] = useState(getDesk);
  const [discountText, setDiscountText] = useState('');
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const given = toGive(bag.lines);
  const gross = handoverMoney(bag).now;
  const discount = Math.min(num(discountText), gross);
  const m = handoverMoney(bag, discount);
  const rest = Math.max(0, totalOf(bag) - discount - (bag.paid || 0));
  const amount = m.finishes || amountText === '' ? m.min : num(amountText);
  const unpriced = given.filter(l => !l.unitPrice);
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const problem = unpriced.length ? `Mettez le prix de : ${unpriced.map(l => l.name).join(', ')}` : amount < m.min ? `Il faut au moins ${formatPrice(m.min)}` : amount > rest + 0.001 && !m.finishes ? `Il ne reste que ${formatPrice(rest)} à payer` : '';

  async function save() {
    setSaving(true);
    try {
      onDone(await handOver(bag.id, { amount, discount, desk, expected: gross }));
    } catch (err) {
      console.error(err);
      toast(WHY[err.message] || "La remise au parent n'a pas été enregistrée. Vérifiez internet.", 'error');
      setSaving(false);
    }
  }

  return (
    <Sheet title={bag.number ? `Remettre le sac ${bagCode(bag.number)}` : 'Remettre au parent'} onClose={onClose}>
      {missing.length > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Il manquera : <bdi>{missing.map(l => l.name).join(', ')}</bdi></p>}
      <div className="flex flex-col gap-1.5 text-[16px] font-bold text-[#52617A]">
        <div className="flex justify-between"><span>{given.reduce((s, l) => s + l.now, 0)} articles pris maintenant</span><span className="tabular-nums">{formatPrice(m.now)}</span></div>
        {discount > 0 && <div className="flex justify-between"><span>Remise</span><span className="tabular-nums">-{formatPrice(discount)}</span></div>}
        <div className="flex justify-between"><span>Avance disponible</span><span className="tabular-nums">{formatPrice((bag.paid || 0) - (bag.spent || 0))}</span></div>
      </div>
      <div className={`rounded-2xl px-5 py-4 ${m.min < 0 ? 'bg-[#FFF6DA]' : 'bg-[#F3F6FB]'}`}>
        <div className="text-[16px] font-bold text-[#52617A]">{m.min < 0 ? 'À rendre au parent' : 'À payer maintenant'}</div>
        <div className="text-[42px] leading-tight font-black tabular-nums">{formatPrice(Math.abs(m.min))}</div>
      </div>
      {isManager && <label className={labelCls}>Remise (DH)<input inputMode="decimal" value={discountText} onChange={e => setDiscountText(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" className={fieldCls} /></label>}
      {!m.finishes && <label className={labelCls}>Le parent paie<input inputMode="decimal" value={amountText} onChange={e => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={String(m.min)} className={fieldCls} /><span>Il peut tout régler maintenant : {formatPrice(rest)}</span></label>}
      {problem && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]"><bdi>{problem}</bdi></p>}
      {!desk ? (
        <div className="flex flex-col gap-2"><p className="text-[16px] font-extrabold">Numéro de cet ordinateur ?</p><div className="grid grid-cols-3 gap-2">{DESKS.map(n => <button key={n} onClick={() => { saveDesk(n); setDesk(n); }} className="press h-14 rounded-xl bg-[#0D47A1] text-white text-[22px] font-black">{n}</button>)}</div></div>
      ) : <button disabled={saving || !!problem} onClick={save} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{saving ? 'Un instant...' : 'Valider et imprimer'}</button>}
    </Sheet>
  );
}

export default function Bag() {
  const { id } = useParams();
  const { isAdmin, isManager } = useAuth();
  const { bag, loading } = useBag(id);
  const { products, findCode } = useProducts();
  const actions = useBagActions();
  const toast = useToast();
  const [sheet, setSheet] = useState(null);
  const lastRef = useRef(null); // last article scanned, for its quantity
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [alert, setAlert] = useState(null); // { title, name }
  const [busy, setBusy] = useState(false);
  const [advance, setAdvance] = useState('');
  const inputRef = useRef(null);
  const queue = useRef(Promise.resolve());

  const locked = bag?.status === 'cancelled' || (bag && bagState(bag) === 'done');
  const focus = useCallback(() => { if (window.matchMedia('(pointer: fine)').matches) setTimeout(() => inputRef.current?.focus(), 0); }, []);
  const close = useCallback(() => { setSheet(null); focus(); }, [focus]);
  useEffect(() => { if (!loading) focus(); }, [loading, focus]);

  // Like the caisse: a scan always lands in the field, and an alert must be
  // closed by hand, never by the next scan.
  useEffect(() => {
    const onKey = e => {
      if (alert) {
        if (e.key === 'Escape') { setAlert(null); focus(); } else if (e.key === 'Enter') { e.preventDefault(); beep(); } else if (e.key.length === 1) e.preventDefault();
        return;
      }
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ' || document.querySelector('.caisse-sheet')) return;
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alert, focus]);

  const missingCount = useMemo(() => (bag?.lines || []).filter(l => missingOf(l) > 0).length, [bag]);

  if (loading) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[19px] font-extrabold text-[#14213D]"><Loading /></div>;
  if (!bag) return <div className="h-full grid place-items-center bg-[#F3F6FB]"><Link to="/admin/preparations" className="text-[19px] font-extrabold text-[#0D47A1] underline">Cette préparation n'existe pas</Link></div>;

  async function run(fn, ok) {
    if (!navigator.onLine) { toast('Il faut internet pour changer un sac', 'error'); return false; }
    setBusy(true);
    try { const r = await fn(); if (ok) setMessage(ok); return r ?? true; } catch (err) {
      if (err.message !== 'nothing') { console.error(err); toast(WHY[err.message] || "Ce n'est pas enregistré. Réessayez.", 'error'); }
      return false;
    } finally { setBusy(false); }
  }

  // Scans are treated one after the other, whatever the speed of the scanner.
  function scan(raw) {
    setCode('');
    const hit = findCode(raw);
    const last = lastRef.current;
    if (!hit && /^\d{1,3}$/.test(raw) && Number(raw) > 0 && last) {
      queue.current = queue.current.then(async () => {
        const l = await run(() => actions.setCount(id, last.id, Number(raw)));
        if (l) setMessage(`${last.name} : ${gotOf(l)}${l.extra ? '' : ` sur ${l.quantity}`}`);
      });
      return;
    }
    if (!hit) { beep(); setAlert({ title: 'Code inconnu', name: raw }); return; }
    const units = hit.lot?.quantity || 1; // the code of a box
    const piece = hit.piece === undefined ? null : { i: hit.piece, n: hit.product.pieces.length }; // a book never sold alone
    if (!navigator.onLine) { beep(); toast('Il faut internet pour remplir un sac', 'error'); return; }
    queue.current = queue.current.then(async () => {
      try {
        const r = await actions.scan(id, hit.product.id, units, piece);
        lastRef.current = hit.product;
        const l = r.line;
        const wait = l ? waitingPieces(hit.product, l) : [];
        if (wait.length) { setMessage(`${hit.product.name} : scannez aussi ${wait.join(' et ')}`); return; }
        setMessage(l && l.quantity > 1 ? `${hit.product.name} : ${gotOf(l)} sur ${l.quantity}` : `${hit.product.name}${r.count > 1 ? ` × ${r.count}` : ''} dans le sac`);
      } catch (err) {
        beep();
        if (err.message === 'wrong') setAlert({ title: "Ce n'est pas sur la liste", name: hit.product.name, extra: hit.product, units, piece });
        else if (err.message === 'already') setAlert({ title: 'Il y est déjà', name: hit.product.name, extra: hit.product, units, piece });
        else { console.error(err); toast(WHY[err.message] || "Le scan n'est pas enregistré, recommencez", 'error'); }
      }
    });
  }

  const state = bagState(bag);
  const total = totalOf(bag);
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const canGive = toGive(bag.lines).length > 0 && bag.status !== 'cancelled';
  const nameOf = pid => products.find(p => p.id === pid)?.name || 'un livre';
  const who = bag.name ? ` (${bag.name})` : '';
  const said = state === 'ready'
    ? `Bonjour, votre commande n° ${bagCode(bag.number)}${who} est prête. Reste à payer : ${formatPrice(Math.max(0, total - bag.paid))}. Pensez à apporter votre ticket. Librairie younasser.`
    : `Bonjour, votre commande n° ${bagCode(bag.number)}${who} est en préparation. Il manque encore : ${missing.filter(l => l.book).map(l => l.name).join(', ') || 'quelques articles'}. Nous vous écrirons dès que tout est là. Librairie younasser.`;

  function handed(r) {
    printTickets([{
      ticketNumber: r.sale.saleNumber, date: new Date(), clientName: [bag.name, bag.number && `sac ${bagCode(bag.number)}`].filter(Boolean).join(', '), desk: r.sale.desk,
      items: r.items.map(i => ({ name: i.name, qty: i.quantity, unitPrice: i.unitPrice, totalPrice: i.totalPrice })),
      subtotal: r.sale.subtotal, discountAmount: r.sale.discountAmount, total: r.sale.total, paymentMethod: 'Espèce',
    }]);
    setSheet({ handed: r });
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white px-3 py-3 md:px-6">
        <div className="max-w-[900px] mx-auto flex items-center gap-3">
          <Link to="/admin/preparations" aria-label="Toutes les préparations" className="press w-11 h-11 shrink-0 grid place-items-center rounded-xl"><ArrowLeft size={24} /></Link>
          {bag.number && <span className="text-[40px] leading-none font-black tabular-nums">{bagCode(bag.number)}</span>}
          <h1 className="flex-1 min-w-0 text-[19px] font-black leading-tight"><bdi>{bag.schoolName || 'Sans liste'}</bdi>{bag.grade && ` ${shortGrade(bag.grade)}`}{(bag.name || bag.phone) && <span className="block text-[15px] font-bold text-[#DCE8FA]"><bdi>{bag.name}</bdi> {bag.phone}</span>}</h1>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[900px] mx-auto px-3.5 md:px-6 py-3.5 flex flex-col gap-3">
          {bag.status === 'cancelled' && <p className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[17px] font-extrabold">Sac annulé</p>}
          {(bag.closed || bag.phone) && (
            <div className="flex flex-wrap gap-2">
              {bag.closed && !locked && <button onClick={() => setSheet({ close: true })} className="press h-12 px-4 rounded-xl bg-white border border-[#C9D5E8] text-[16px] font-extrabold flex items-center gap-2"><Printer size={19} /> Ticket du total</button>}
              {bag.phone && !locked && <a href={whatsappTo(bag.phone, said)} target="_blank" rel="noopener noreferrer" className="press h-12 px-4 rounded-xl bg-white border border-[#C9D5E8] text-[16px] font-extrabold flex items-center gap-2"><MessageCircle size={19} /> {state === 'ready' ? 'Dire que c\'est prêt' : 'WhatsApp'}</a>}
            </div>
          )}

          {bag.closed && !locked && !bag.spent && bag.printedTotal != null && Math.abs(bag.printedTotal - total) > 0.004 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">Le total a changé depuis le ticket imprimé : {formatPrice(bag.printedTotal)} avant, {formatPrice(total)} maintenant. Réimprimez le ticket du total.</p>}
          {!locked && (
            <form onSubmit={e => { e.preventDefault(); if (code.trim()) scan(code.trim()); }} className="flex items-center gap-2 bg-white border-2 border-[#0D47A1] rounded-xl pl-4 pr-1.5 h-[60px]">
              <input ref={inputRef} value={code} onChange={e => setCode(e.target.value)} placeholder="Scanner, ou code puis quantité" aria-label="Code" autoComplete="off" spellCheck={false} className="flex-1 min-w-0 h-11 bg-transparent text-[18px] font-bold outline-none placeholder:text-[#52617A] placeholder:font-semibold" />
              <ScanButton onCode={scan} />
            </form>
          )}
          <p role="status" className="min-h-6 text-[16px] font-extrabold text-[#1B6B3A]"><bdi>{message}</bdi></p>

          <h2 className="text-[18px] font-black">{!bag.lines.length ? 'Scannez le premier article' : missingCount ? `Il manque ${missingCount} sur ${bag.lines.length}` : state === 'done' ? 'Tout est pris' : 'Le sac est complet'}</h2>
          <ul className="flex flex-col gap-2">
            {[...bag.lines.keys()].sort((a, b) => (missingOf(bag.lines[b]) > 0) - (missingOf(bag.lines[a]) > 0) || a - b).map(i => {
              const l = bag.lines[i];
              return <Row key={`${i}-${keyOf(l)}`} line={l} products={products} locked={locked} busy={busy} onOpen={() => setSheet({ edit: i })} onFill={() => run(() => actions.fillLine(id, i, keyOf(l)), `${l.name} dans le sac`)} onEmpty={() => run(() => actions.emptyLine(id, i, keyOf(l)), `${l.name} retiré`)} />;
            })}
          </ul>
          {!locked && <button onClick={() => setSheet({ pick: 'new' })} className="press h-14 rounded-2xl border-2 border-dashed border-[#0D47A1] text-[#0D47A1] text-[17px] font-extrabold flex items-center justify-center gap-2"><Plus size={21} /> Ajouter ce qui manque</button>}
          {bag.listImage && <a href={bag.listImage} target="_blank" rel="noopener noreferrer" className="min-h-11 inline-flex items-center text-[16px] font-extrabold text-[#0D47A1] underline">Voir la feuille de l'école</a>}
          {bag.payments?.length > 0 && <section className="bg-white rounded-2xl p-4"><h2 className="text-[17px] font-black mb-1">Argent reçu</h2>{bag.payments.map((p, i) => <div key={i} className="flex justify-between gap-3 py-1.5 text-[16px] font-bold"><span>{new Date(p.at).toLocaleDateString('fr-FR')} · {p.kind === 'advance' ? 'Avance' : p.kind === 'refund' ? 'Rendu' : p.amount < 0 ? 'Rendu' : 'Remise du sac'}{p.by && <span className="text-[#52617A]"> · {p.by}</span>}</span><span className="font-black tabular-nums">{formatPrice(p.amount)}</span></div>)}</section>}
          {!locked && isManager && !bag.spent && <button onClick={async () => { if (window.confirm(`Annuler ce sac ?${bag.paid ? ` Rendez ${formatPrice(bag.paid)} au parent.` : ''} Les articles du sac retournent au stock.`) && await run(() => actions.cancelBag(id))) toast('Sac annulé'); }} className="press self-start h-11 text-[15px] font-extrabold text-[#B3261E]">Annuler ce sac</button>}
          {isAdmin && bag.spent > 0 && bag.status !== 'cancelled' && <button disabled={busy} onClick={async () => { if (window.confirm("Annuler ce sac ? Son argent ne sera plus compté. Sa vente doit déjà être effacée dans Ventes.") && await run(() => actions.saleErased(id))) toast('Sac annulé'); }} className="press self-start h-11 text-[15px] font-extrabold text-[#B3261E] disabled:opacity-50">Annuler ce sac</button>}
        </div>
      </div>

      <footer className="shrink-0 bg-white border-t border-[#E4EAF4] px-4 py-3 md:px-6">
        <div className="max-w-[900px] mx-auto flex flex-wrap items-center gap-2.5">
          <div className="flex-1 min-w-[150px]"><div className="text-[14px] font-bold text-[#52617A]">Total {formatPrice(total)} · payé {formatPrice(bag.paid)}</div><div className="text-[23px] leading-tight font-black tabular-nums">{total - bag.paid < 0 ? 'En trop' : 'Reste'} {formatPrice(Math.abs(total - bag.paid))}</div></div>
          {!locked && bag.closed && <button onClick={() => { setAdvance(''); setSheet({ advance: true }); }} className="press h-14 px-4 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">+ Avance</button>}
          {!locked && <button disabled={!canGive || busy} onClick={() => setSheet({ give: true })} className={`press h-14 px-5 rounded-2xl text-[17px] font-black disabled:opacity-50 ${bag.closed ? 'bg-[#FFC107]' : 'border border-[#C9D5E8]'}`}>Remettre au parent</button>}
          {!locked && !bag.closed && <button disabled={!bag.lines.length || busy} onClick={() => setSheet({ close: true })} className="press h-14 px-5 rounded-2xl bg-[#FFC107] text-[17px] font-black disabled:opacity-50">Terminer le sac</button>}
        </div>
      </footer>

      {sheet?.close && <CloseBag bag={bag} onClose={close} onSave={async (info, amount) => { const r = await run(() => actions.closeBag(id, info, amount)); if (r) { close(); printTotal(r, nameOf); } }} busy={busy} />}
      {sheet?.edit !== undefined && bag.lines[sheet.edit] && (
        <EditLine line={bag.lines[sheet.edit]} normal={getPrice(products.find(p => p.id === bag.lines[sheet.edit].productId)).price} onClose={close}
          onSave={async d => { if (await run(() => actions.editLine(id, sheet.edit, keyOf(bag.lines[sheet.edit]), { productId: bag.lines[sheet.edit].productId, ...d }))) close(); }}
          onRemove={async () => { if (await run(() => actions.removeLine(id, sheet.edit, keyOf(bag.lines[sheet.edit])))) close(); }}
          onChangeProduct={() => setSheet({ pick: sheet.edit })} />
      )}
      {sheet?.pick !== undefined && (
        <PickProduct line={sheet.pick === 'new' ? null : { listText: bag.lines[sheet.pick].listText || bag.lines[sheet.pick].name }} products={products} onClose={close}
          onText={sheet.pick === 'new' ? async text => { if (await run(() => actions.addLine(id, newLine(null, { name: text, book: true })))) close(); } : undefined}
          onPick={async p => {
            const old = sheet.pick === 'new' ? null : bag.lines[sheet.pick];
            const done = old
              ? await run(() => { const l = newLine(p, { quantity: old.quantity, listText: old.listText }); return actions.editLine(id, sheet.pick, keyOf(old), l); })
              : await run(() => actions.addLine(id, newLine(p)));
            if (done) close();
          }} />
      )}
      {sheet?.advance && (
        <Sheet title="Ajouter une avance" onClose={close}>
          <label className={labelCls}>Montant (DH)<input autoFocus inputMode="decimal" value={advance} onChange={e => setAdvance(e.target.value.replace(/[^\d.,]/g, ''))} className={fieldCls} /></label>
          <button disabled={!(num(advance) > 0) || busy} onClick={async () => { if (await run(() => actions.addPayment(id, num(advance)), 'Avance enregistrée')) close(); }} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-50">Enregistrer</button>
        </Sheet>
      )}
      {sheet?.give && <HandOver bag={bag} handOver={actions.handOver} onDone={handed} onClose={close} />}
      {sheet?.handed && (
        <Sheet title={sheet.handed.state === 'done' ? 'Sac terminé' : 'Sac remis, incomplet'} onClose={close}>
          <div className="flex flex-col items-center gap-3 text-center"><DoneDrawing /><p className="text-[18px] font-extrabold">Ticket {sheet.handed.sale.saleNumber}</p>{sheet.handed.state !== 'done' && <p className="text-[16px] font-bold text-[#52617A]">Le parent garde son ticket pour le reste.</p>}</div>
          {isManager && sheet.handed.sale.total > 0 && <button onClick={() => setSheet({ invoice: sheet.handed.sale })} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[17px] font-extrabold">Facture</button>}
          <button autoFocus onClick={close} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black">Terminé</button>
        </Sheet>
      )}
      {sheet?.invoice && <InvoiceSheet sales={[sheet.invoice]} onClose={close} />}
      {alert && (
        <div role="alertdialog" aria-modal="true" aria-label={alert.title} className="fixed inset-0 z-[80] bg-[#B3261E] text-white grid place-items-center p-6 text-center">
          <div className="flex flex-col items-center gap-5 max-w-[640px]">
            <div className="text-[38px] md:text-[52px] font-black leading-tight">{alert.title}</div>
            <div className="text-[23px] font-extrabold leading-snug break-words"><bdi>{alert.name}</bdi></div>
            <button onClick={() => { setAlert(null); focus(); }} className="press h-16 px-12 rounded-2xl bg-white text-[#8C1D18] text-[21px] font-black">Compris</button>
            {alert.extra && !locked && <button onClick={() => { const p = alert.extra; setAlert(null); focus(); run(() => actions.addExtra(id, p, alert.units, alert.piece), `${p.name} ajouté en plus`); lastRef.current = p; }} className="press min-h-12 px-5 text-[17px] font-extrabold underline">Le client le veut en plus</button>}
          </div>
        </div>
      )}
    </div>
  );
}
