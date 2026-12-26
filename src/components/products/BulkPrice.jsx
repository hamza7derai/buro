import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useProducts } from '../../hooks/useProducts';
import { formatPrice } from '../../lib/pricing';
import { changePrice, planChanges, pricePlan, toNumber } from '../../lib/productSmart';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import { useToast } from '../Toast';

const chip = on => `press h-12 px-4 rounded-xl text-[16px] font-extrabold ${on ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA]'}`;
const MODES = [['percent', 'En %'], ['amount', 'En DH'], ['set', 'Même prix']];

// New price for several products at once. Nothing is saved before the list of
// old and new prices has been seen.
export default function BulkPrice({ products, onClose, onDone }) {
  const { isAdmin } = useAuth();
  const { variantBarcodeIndex, savePrices, getCost } = useProducts();
  const toast = useToast();
  const [mode, setMode] = useState('percent');
  const [down, setDown] = useState(false);
  const [text, setText] = useState('');
  const [round, setRound] = useState('0');
  const [busy, setBusy] = useState(false);

  const value = toNumber(text);
  const plans = useMemo(() => {
    if (value === null) return [];
    const how = { mode, value: mode !== 'set' && down ? -value : value, round: mode === 'set' ? 0 : round };
    return products.map(p => pricePlan(p, variantBarcodeIndex.filter(v => v.productId === p.id), x => changePrice(x, how)));
  }, [products, variantBarcodeIndex, mode, value, down, round]);
  const changed = plans.filter(planChanges);
  const zero = changed.some(p => p.after <= 0 || p.colors.some(c => c.after <= 0));
  const unpriced = mode !== 'set' ? plans.filter(p => !p.before && !p.colors.some(c => c.before)).length : 0;
  const lots = changed.filter(p => p.product.bulkOffersEnabled !== false && p.product.bulkOffers?.length).length;

  async function save(e) {
    e.preventDefault();
    if (!changed.length || busy || zero) return;
    if (!navigator.onLine) { toast('Il faut internet pour changer les prix', 'error'); return; }
    setBusy(true);
    try {
      const n = await savePrices(changed);
      toast(`${changed.length} prix changé${n > 1 ? 's' : ''}`);
      onDone();
    } catch (err) {
      console.error(err);
      toast(err.done ? 'Une partie seulement est enregistrée. Vérifiez la liste avant de recommencer.' : 'Les prix ne sont pas changés. Réessayez.', 'error');
      if (err.done) onDone(); else setBusy(false);
    }
  }

  return (
    <Sheet title={`Changer ${products.length} prix`} onClose={onClose} wide>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Comment">{MODES.map(([v, l]) => <button type="button" key={v} aria-pressed={mode === v} onClick={() => setMode(v)} className={chip(mode === v)}>{l}</button>)}</div>
        <div className="flex items-end gap-2.5">
          {mode !== 'set' && <div className="flex gap-2" role="group" aria-label="Sens"><button type="button" aria-pressed={!down} onClick={() => setDown(false)} className={`${chip(!down)} !h-[52px]`}>Monter</button><button type="button" aria-pressed={down} onClick={() => setDown(true)} className={`${chip(down)} !h-[52px]`}>Baisser</button></div>}
          <label className={`${labelCls} flex-1 min-w-0`}>{mode === 'percent' ? 'De combien de %' : mode === 'amount' ? 'De combien de DH' : 'Prix (DH)'}<input autoFocus inputMode="decimal" value={text} onChange={e => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 7))} className={fieldCls} /></label>
        </div>
        {mode !== 'set' && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Arrondir"><span className="text-[15px] font-bold text-[#52617A] mr-1">Arrondir</span>{[['0', 'Non'], ['0.5', 'à 0,50'], ['1', 'à 1 DH']].map(([v, l]) => <button type="button" key={v} aria-pressed={round === v} onClick={() => setRound(v)} className={chip(round === v)}>{l}</button>)}</div>}
        {unpriced > 0 && <p className="text-[15px] font-bold text-[#52617A]">{unpriced} sans prix : ils ne changent pas.</p>}
        {lots > 0 && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[15px] font-extrabold">{lots} se vend{lots > 1 ? 'ent' : ''} aussi par boîte. Le prix de la boîte ne change pas, vérifiez-le après.</p>}
        {zero && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Un prix arriverait à 0 DH.</p>}
        {changed.length > 0 && (
          <ul className="max-h-[38vh] overflow-y-auto bg-[#F3F6FB] rounded-2xl px-4">
            {changed.map(p => {
              const loss = isAdmin && getCost(p.product) > 0 && p.after < getCost(p.product);
              const lines = p.colors.length ? p.colors : [p];
              return <li key={p.product.id} className="py-2.5 border-t border-[#E4EAF4] first:border-t-0"><div className="text-[16px] font-extrabold leading-snug"><bdi>{p.product.name}</bdi></div>{lines.map((c, i) => <div key={i} className="flex justify-between gap-3 text-[16px] tabular-nums"><span className="font-bold text-[#52617A]">{c.label || ''}{loss && !c.label ? <span className="text-[#B3261E] font-extrabold">Sous le prix d'achat</span> : ''}</span><span className="font-black"><span className="font-bold text-[#52617A]">{formatPrice(c.before)}</span> → {formatPrice(c.after)}</span></div>)}</li>;
            })}
          </ul>
        )}
        <button disabled={busy || !changed.length || zero} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : `Changer ${changed.length} prix`}</button>
      </form>
    </Sheet>
  );
}
