import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { useArrival, useArrivalActions } from '../hooks/useArrivals';
import { useProducts } from '../hooks/useProducts';
import SearchField from '../components/SearchField';
import Sheet from '../components/caisse/Sheet';
import { useToast } from '../components/Toast';
import { flat } from '../lib/codes';
import { gotOf, totalsOf } from '../lib/purchases';
import { beep } from '../lib/beep';
import Loading from '../components/Loading';

// Counting the boxes with a phone while the bon is typed on the computer. Each
// line is saved alone, so both can work at the same time.
export default function ArrivalCount() {
  const { id } = useParams();
  const { arrival, loading } = useArrival(id);
  const { products, findCode } = useProducts();
  const { setCount } = useArrivalActions();
  const navigate = useNavigate();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [lit, setLit] = useState(null);
  const [unknown, setUnknown] = useState('');
  const inputRef = useRef(null);
  useEffect(() => { if (lit) document.getElementById(lit)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [lit]);

  if (loading) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[17px] font-bold text-[#52617A]"><Loading /></div>;
  if (arrival?.status !== 'draft') return <div className="h-full grid place-items-center bg-[#F3F6FB] text-center text-[18px] font-extrabold p-6"><div>{arrival ? 'Cet arrivage est déjà terminé.' : "Cet arrivage n'existe plus."}<Link to="/admin/achats" className="mt-4 h-12 rounded-xl bg-[#FFC107] grid place-items-center">Retour aux achats</Link></div></div>;

  const { lines } = arrival;
  const counts = arrival.counts || {};
  const nameOf = l => (l.isNew || !l.productId || l.check ? l.name : products.find(p => p.id === l.productId)?.name || l.name) || l.code;
  const done = lines.filter(l => counts[l.key]?.ok).length;
  const { missingUnits } = totalsOf(lines, counts);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const shown = lines.filter(l => words.every(w => flat(`${nameOf(l)} ${l.code}`).includes(w)));

  const put = (l, data) => setCount(id, l.key, { ...counts[l.key], ...data }).catch(err => { console.error(err); toast('Pas enregistré. Vérifiez internet.', 'error'); });
  function onCode(code) {
    setQ('');
    const c = flat(code).trim();
    const hit = findCode(code);
    const line = lines.find(l => (hit && l.productId === hit.product.id && !l.check) || [l.code, l.barcode, counts[l.key]?.barcode].some(x => x && flat(x) === c));
    if (line) { beep(); setLit(line.key); return; }
    if (hit) { toast(`${hit.product.name} n'est pas dans ce bon`, 'error'); return; }
    if (/^\d{8,}$/.test(c)) { setUnknown(c); return; }
    toast('Rien trouvé', 'error');
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <header className="shrink-0 bg-[#0D47A1] text-white px-3 pt-3 pb-4">
        <div className="max-w-[640px] mx-auto">
          <div className="flex items-center gap-1"><Link to={`/admin/achats/arrivage/${id}`} aria-label="Retour" className="press w-11 h-11 grid place-items-center"><ArrowLeft size={24} /></Link><h1 className="text-[24px] font-black">Pointage</h1></div>
          <div className="px-1 text-[16px] font-bold text-[#DCE8FA]"><bdi>{arrival.supplierName || 'Fournisseur à choisir'}</bdi>{arrival.number && `, bon ${arrival.number}`}</div>
          <div role="progressbar" aria-label="Articles comptés" aria-valuenow={done} aria-valuemin={0} aria-valuemax={lines.length} className="my-3 h-2.5 rounded-full bg-white/20 overflow-hidden"><div className="h-full rounded-full bg-[#FFC107] transition-[width]" style={{ width: `${lines.length ? done / lines.length * 100 : 0}%` }} /></div>
          <SearchField value={q} onChange={setQ} onCode={onCode} placeholder="Scanner un livre, ou son nom" inputRef={inputRef} />
        </div>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
        <div className="max-w-[640px] mx-auto flex flex-col gap-2.5">
          {shown.map(l => {
            const got = gotOf(l, counts);
            const ok = !!counts[l.key]?.ok;
            const short = got < (l.qty || 0);
            return (
              <article key={l.key} id={l.key} className={`rounded-2xl pl-4 pr-3 py-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 ${short ? 'bg-[#FBE3E1]' : 'bg-white'} ${lit === l.key ? 'ring-[3px] ring-[#FFC107]' : ''}`}>
                <div className="flex-1 min-w-[120px]"><div className="text-[17px] font-extrabold leading-tight"><bdi>{nameOf(l)}</bdi></div>{short ? <div className="text-[15px] font-black text-[#8C1D18]">Manque {l.qty - got} sur {l.qty}</div> : got > l.qty && <div className="text-[15px] font-black text-[#0D47A1]">{got - l.qty} en plus</div>}</div>
                <div className="flex items-center gap-2 ml-auto">
                  <button onClick={() => put(l, { got: Math.max(0, got - 1) })} aria-label={`Un de moins, ${nameOf(l)}`} className="press w-11 h-12 rounded-xl bg-[#E3EBF7] text-[#0D47A1] text-[24px] font-black">−</button>
                  <input key={got} defaultValue={got} inputMode="numeric" aria-label={`Quantité reçue, ${nameOf(l)}`} onFocus={e => e.target.select()} onKeyDown={e => e.key === 'Enter' && e.target.blur()} onBlur={e => { const n = parseInt(e.target.value, 10); if (n >= 0 && n !== got) put(l, { got: n, ok: true }); else e.target.value = got; }} className="w-[58px] h-12 rounded-xl border border-[#C9D5E8] bg-white text-center text-[21px] font-black tabular-nums outline-none focus:border-[#0D47A1]" />
                  <button onClick={() => put(l, { ok: !ok })} aria-pressed={ok} aria-label={`Compté, ${nameOf(l)}`} className={`press w-[52px] h-[52px] rounded-2xl border-2 grid place-items-center text-white ${ok ? 'bg-[#0D47A1] border-[#0D47A1]' : 'bg-white border-[#9DB0CC]'}`}><Check size={28} strokeWidth={3.5} /></button>
                </div>
              </article>
            );
          })}
          {!shown.length && <p className="py-10 text-center text-[17px] font-extrabold text-[#52617A]">Rien dans ce bon avec ce nom</p>}
        </div>
      </main>
      <footer className="shrink-0 bg-white border-t border-[#C9D5E8] px-3.5 py-3"><div className="max-w-[640px] mx-auto flex flex-col gap-2.5">
        <div aria-live="polite" className="text-[17px] font-extrabold">{done} sur {lines.length} comptés{missingUnits > 0 && `, ${missingUnits} à réclamer`}</div>
        <button onClick={() => navigate(`/admin/achats/arrivage/${id}`)} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black">Terminer le pointage</button>
      </div></footer>
      {unknown && (
        <Sheet title="Code inconnu" onClose={() => setUnknown('')}>
          <p className="text-[16px] font-bold">Quel article porte le code <b className="font-black">{unknown}</b> ? Il sera retenu.</p>
          <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto">{lines.filter(l => !l.barcode && !counts[l.key]?.barcode && (l.isNew || !products.find(p => p.id === l.productId)?.barcode)).map(l => <button key={l.key} onClick={() => { put(l, { barcode: unknown }); setLit(l.key); setUnknown(''); }} className="press shrink-0 min-h-14 px-4 py-2 rounded-xl bg-[#F3F6FB] text-left text-[17px] font-extrabold"><bdi>{nameOf(l)}</bdi></button>)}</div>
        </Sheet>
      )}
    </div>
  );
}
