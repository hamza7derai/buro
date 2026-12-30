import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Printer } from 'lucide-react';
import Sheet from '../components/caisse/Sheet';
import { printBox } from '../components/orders/printOrder';
import { Code, soft, WHY, yellow } from '../components/orders/ui';
import ScanButton from '../components/ScanButton';
import Thumb from '../components/Thumb';
import { useToast } from '../components/Toast';
import { useOrder, useRun } from '../hooks/useOrder';
import { useOrderActions } from '../hooks/useOrderActions';
import { useProducts } from '../hooks/useProducts';
import { givenOf, gotOf, missingOf, missingParts } from '../lib/bags';
import { waitingPieces } from '../lib/compose';
import { beep } from '../lib/beep';
import { allIn, isHome, nameOf, nowOf, restOf } from '../lib/orders';
import Loading from '../components/Loading';

const REFUSED = { wrong: "Ce n'est pas dans la commande", already: 'Il y est déjà', color: "Ce n'est pas la bonne couleur" };

// Filling the box of one order: a scan puts one article in, a wrong one is refused.
export default function PrepareOrder() {
  const { id } = useParams();
  const { order, loading } = useOrder(id);
  const { products, findCode } = useProducts();
  const actions = useOrderActions();
  const { busy, run } = useRun();
  const toast = useToast();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [alert, setAlert] = useState(null);
  const [open, setOpen] = useState(null);
  const inputRef = useRef(null);
  const last = useRef(null);
  const queue = useRef(Promise.resolve());

  const focus = useCallback(() => { if (window.matchMedia('(pointer: fine)').matches) setTimeout(() => inputRef.current?.focus(), 0); }, []);
  useEffect(() => { if (!loading) focus(); }, [loading, focus]);
  // Like the caisse: a scan always lands in the field, and an alert must be closed
  // by hand, never by the next scan.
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

  const back = `/admin/commandes/${id}`;
  if (loading) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[19px] font-extrabold"><Loading /></div>;
  if (!order || !['pack', 'ready'].includes(order.step)) return <div className="h-full bg-[#F3F6FB] flex flex-col items-center justify-center gap-4 p-6 text-center text-[#14213D]"><p className="text-[20px] font-extrabold">{order?.step === 'call' ? 'Il faut d\'abord appeler le client' : order?.step === 'wait' ? 'Cette commande attend un article' : 'Rien à préparer'}</p><Link to={order ? back : '/admin/commandes'} className={yellow}>Voir la commande</Link></div>;

  const now = nowOf(order.lines);
  const later = restOf(order.lines).filter(l => !now.includes(l));
  const pieces = now.reduce((s, l) => s + l.quantity - givenOf(l), 0);
  const inside = now.reduce((s, l) => s + gotOf(l) - givenOf(l), 0);
  const full = allIn(order.lines);

  function scan(raw) {
    setCode('');
    const hit = findCode(raw);
    if (!hit && /^\d{1,3}$/.test(raw) && Number(raw) > 0 && last.current) {
      const product = last.current;
      queue.current = queue.current.then(async () => { const l = await run(() => actions.setCount(id, product.id, Number(raw))); if (l) setMessage(`${product.name} : ${gotOf(l)} sur ${l.quantity}`); });
      return;
    }
    if (!hit) { beep(); setAlert({ title: 'Code inconnu', name: raw }); return; }
    if (!navigator.onLine) { beep(); toast(WHY.offline, 'error'); return; }
    queue.current = queue.current.then(async () => {
      try {
        const r = await actions.scan(id, hit.product.id, hit.lot?.quantity || 1, hit.variant?.id || null, hit.piece === undefined ? null : { i: hit.piece, n: hit.product.pieces.length });
        last.current = hit.product;
        const wait = waitingPieces(hit.product, r.line);
        if (wait.length) { setMessage(`${hit.product.name} : scannez aussi ${wait.join(' et ')}`); return; }
        setMessage(r.line.quantity > 1 ? `${hit.product.name} : ${gotOf(r.line)} sur ${r.line.quantity}` : hit.product.name);
      } catch (err) {
        beep();
        if (REFUSED[err.message]) setAlert({ title: REFUSED[err.message], name: hit.product.name });
        else { console.error(err); toast(WHY[err.message] || "Le scan n'est pas enregistré, recommencez", 'error'); }
      }
    });
  }

  async function finish() {
    const r = await run(() => actions.ready(id));
    if (!r) return;
    printBox(r);
    navigate(back, { replace: true });
  }

  const nameOfPart = pid => products.find(p => p.id === pid)?.name || 'un livre';
  const row = l => {
    const done = missingOf(l) === 0;
    const given = givenOf(l) >= l.quantity;
    const parts = l.parts?.some(p => l.partsGot?.[p]) && !done ? missingParts(l).map(nameOfPart).join(', ') : done ? '' : waitingPieces(products.find(p => p.id === l.productId), l).join(', ');
    return (
      <li key={l.key} className={`rounded-2xl p-3 flex items-center gap-3 ${done ? 'bg-[#E3F1E7]' : 'bg-white'}`}>
        <button onClick={() => setOpen(l)} className="flex-1 min-w-0 min-h-[52px] flex items-center gap-3 text-left">
          <Thumb src={products.find(p => p.id === l.productId)?.mainImage} className="w-[54px] h-[54px]" />
          <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-snug"><bdi>{nameOf(l)}</bdi>{parts && <span className="block text-[15px] text-[#A33B00]">Manque : <bdi>{parts}</bdi></span>}{!done && order.lacks.some(x => x.key === l.key) && <span className="block text-[15px] text-[#A33B00]">Le stock dit qu'il n'y en a plus</span>}</span>
          {l.quantity > 1 && <span className="text-[21px] font-black tabular-nums">{gotOf(l)}/{l.quantity}</span>}
        </button>
        {!given && <button disabled={busy} aria-pressed={done} aria-label={`${done ? 'Enlever' : 'Mettre'} ${nameOf(l)}`} onClick={() => run(() => (done ? actions.empty(id, l.key) : actions.fill(id, l.key)))} className={`press w-[50px] h-[50px] shrink-0 rounded-[13px] grid place-items-center ${done ? 'bg-[#1B6B3A] text-white' : 'border-2 border-[#C9D5E8] text-[#8A9BB5]'}`}><Check size={26} strokeWidth={3} /></button>}
      </li>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white px-3.5 md:px-6 py-3.5">
        <div className="max-w-[900px] mx-auto flex flex-col gap-2.5">
          <div className="flex items-center gap-2.5"><Link to={back} aria-label="Retour" className="press w-11 h-11 -ml-2 grid place-items-center"><ArrowLeft size={25} /></Link><h1 className="flex-1 min-w-0 text-[23px] font-black leading-tight"><bdi>{order.clientName}</bdi><span className="block text-[15px] font-bold text-[#DCE8FA]">{isHome(order) ? 'À livrer' : 'Il vient au magasin'}</span></h1><Code order={order} className="text-[24px]" /></div>
          <div className="flex items-center gap-3"><span className="flex-1 h-2.5 rounded-full bg-[#2A5DB0] overflow-hidden"><span className="block h-full rounded-full bg-[#FFC107] transition-[width]" style={{ width: `${pieces ? inside / pieces * 100 : 0}%` }} /></span><span className="text-[20px] font-black tabular-nums">{inside} sur {pieces}</span></div>
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[900px] mx-auto p-3.5 md:px-6 flex flex-col gap-2.5">
          <form onSubmit={e => { e.preventDefault(); if (code.trim()) scan(code.trim()); }} className="flex items-center gap-2 bg-white border-2 border-[#0D47A1] rounded-xl pl-4 pr-1.5 h-[60px]">
            <input ref={inputRef} value={code} onChange={e => setCode(e.target.value)} placeholder="Scanner, ou code puis quantité" aria-label="Code" autoComplete="off" spellCheck={false} className="flex-1 min-w-0 h-11 bg-transparent text-[18px] font-bold outline-none placeholder:text-[#52617A] placeholder:font-semibold" />
            <ScanButton onCode={scan} />
          </form>
          <p role="status" className="min-h-6 text-[16px] font-extrabold text-[#1B6B3A]"><bdi>{message}</bdi></p>
          <ul className="flex flex-col gap-2">{[...now].sort((a, b) => (missingOf(b) > 0) - (missingOf(a) > 0)).map(row)}</ul>
          {!full && <button disabled={busy} onClick={() => window.confirm('Tout le reste est vraiment dans le carton ?') && run(() => actions.fillEverything(id), 'Tout est dans le carton')} className={`${soft} !min-h-14`}><Check size={21} strokeWidth={3} /> Tout est là</button>}
          {later.length > 0 && <section className="mt-2"><h2 className="mb-2 text-[18px] font-black">Pas cette fois</h2><ul className="flex flex-col gap-2 opacity-70">{later.map(row)}</ul></section>}
        </div>
      </div>
      {full && <footer className="shrink-0 bg-white border-t border-[#E4EAF4] p-3.5 md:px-6"><div className="max-w-[900px] mx-auto"><button disabled={busy} onClick={finish} className={`${yellow} w-full !min-h-[60px]`}><Printer size={23} /> Prête, imprimer le ticket</button></div></footer>}

      {open && (
        <Sheet title={nameOf(open)} onClose={() => { setOpen(null); focus(); }}>
          <Thumb src={products.find(p => p.id === open.productId)?.mainImage} className="w-full h-[220px] [&_img]:object-contain" />
          {open.asked && <p className="text-[16px] font-bold text-[#52617A]">Choisi à la place de : <bdi>{open.asked}</bdi></p>}
          {missingOf(open) > 0 && <><button disabled={busy} onClick={async () => { if (await run(() => actions.notFound(id, open.key), 'Il faut rappeler le client')) navigate(back, { replace: true }); }} className={`${soft} !min-h-14`}>Je ne le trouve pas</button><p className="text-[15px] font-bold text-[#52617A]">La commande retourne dans « À appeler ».</p></>}
        </Sheet>
      )}
      {alert && (
        <div role="alertdialog" aria-modal="true" aria-label={alert.title} className="fixed inset-0 z-[80] bg-[#B3261E] text-white grid place-items-center p-6 text-center">
          <div className="flex flex-col items-center gap-5 max-w-[640px]"><div className="text-[38px] md:text-[52px] font-black leading-tight">{alert.title}</div><div className="text-[23px] font-extrabold leading-snug break-words"><bdi>{alert.name}</bdi></div><button onClick={() => { setAlert(null); focus(); }} className="press h-16 px-12 rounded-2xl bg-white text-[#8C1D18] text-[21px] font-black">Compris</button></div>
        </div>
      )}
    </div>
  );
}
