import { useRef, useState } from 'react';
import { Camera, Check } from 'lucide-react';
import { formatPrice, getPrice } from '../../lib/pricing';
import PromoTag from '../PromoTag';
import { productCodes } from '../../lib/codes';
import { toNumber } from '../../lib/productSmart';
import { isCounted, stockLevel } from '../../lib/stock';
import Thumb from '../Thumb';

const inputCls = 'h-12 rounded-xl border-2 border-[#C9D5E8] bg-white px-3 text-[18px] font-black tabular-nums outline-none focus:border-[#0D47A1]';

// Enter saves and goes to the same field of the next row.
function QuickInput({ kind, label, initial = '', onSave, autoOpen, onClose }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const ref = useRef(null);
  const busy = useRef(false);
  const last = useRef(initial); // leaving the field after Enter must not save twice

  async function save(next) {
    if (busy.current) return;
    if (value.trim() === last.current) { if (next) goNext(); onClose?.(); return; }
    busy.current = true;
    const problem = await onSave(value.trim());
    busy.current = false;
    if (!problem) last.current = value.trim();
    if (problem) { setError(problem); ref.current?.select(); return; }
    setError('');
    if (next) goNext();
    onClose?.();
  }
  function goNext() {
    const all = [...document.querySelectorAll('input[data-quick]')];
    const after = all[all.indexOf(ref.current) + 1];
    if (after) { after.focus(); after.scrollIntoView({ block: 'center' }); }
  }
  return (
    <span className="flex flex-col items-end gap-1 shrink-0">
      <input ref={ref} data-quick autoFocus={autoOpen} aria-label={label} aria-invalid={!!error} value={value} inputMode={kind === 'price' ? 'decimal' : 'text'} autoComplete="off" autoCapitalize="off"
        placeholder={kind === 'price' ? 'Prix' : 'Code'} className={`${inputCls} ${kind === 'price' ? 'w-[104px] text-right' : 'w-[160px]'} ${error ? '!border-[#B3261E]' : ''}`}
        onFocus={e => e.target.select()} onChange={e => { setValue(kind === 'price' ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save(true); } else if (e.key === 'Escape') { setValue(initial); setError(''); onClose?.(); } }}
        onBlur={() => save(false)} />
      {error && <span role="alert" className="max-w-[180px] text-right text-[14px] font-extrabold text-[#B3261E]"><bdi>{error}</bdi></span>}
    </span>
  );
}

const Done = () => <span aria-label="Fait" className="w-12 h-12 shrink-0 rounded-xl bg-[#1B6B3A] text-white grid place-items-center"><Check size={24} strokeWidth={3} /></span>;

export default function ProductRow({ product, mode, fixed, meta, mixed, cost, suggestion, checked, canPick = true, onCheck, onOpen, onPrice, onCode, onPhoto, onAccept }) {
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const level = stockLevel(product);
  const promo = getPrice(product);
  const price = product.basePriceSell || 0;
  const savePrice = v => { const n = toNumber(v); if (!(n > 0)) return 'Prix ?'; if (n > 99999) return 'Trop grand'; return onPrice(product, n); };

  return (
    <li className={`rounded-2xl pl-2.5 pr-2.5 sm:px-3 py-2 sm:py-2.5 flex items-center gap-2 sm:gap-3 ${fixed ? 'bg-[#E3F1E7]' : checked ? 'bg-[#EAF0FA]' : 'bg-white'}`}>
      {canPick && <label className="w-7 h-12 shrink-0 grid place-items-center cursor-pointer"><input type="checkbox" checked={checked} onChange={() => onCheck(product.id)} aria-label={`Choisir ${product.name}`} className="w-5 h-5 accent-[#0D47A1]" /></label>}
      <button onClick={() => onOpen(product)} className="flex-1 min-w-0 min-h-12 flex items-center gap-2.5 sm:gap-3 text-left">
        <Thumb src={product.mainImage} className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />
        <span className="flex-1 min-w-0">
          <span className={`block text-[16px] font-extrabold leading-snug ${product.isVisible === false ? 'text-[#52617A]' : ''}`}><bdi>{product.name}</bdi></span>
          <span className="block text-[14px] font-bold text-[#52617A] leading-snug break-words"><bdi>{meta || productCodes(product)[0]}</bdi>{meta && productCodes(product)[0] && <span className="hidden sm:inline"> · {productCodes(product)[0]}</span>}{product.isVisible === false && ' · caché du site'}</span>
          {promo.oldPrice && <PromoTag price={promo.price} oldPrice={promo.oldPrice} />}
          {mode === 'loss' && <span className="block text-[14px] font-extrabold text-[#B3261E]">Acheté {formatPrice(cost)}</span>}
          {mode === 'shelf' && !fixed && suggestion && <span className="block text-[15px] font-extrabold text-[#0D47A1]"><bdi>{suggestion}</bdi> ?</span>}
        </span>
      </button>
      {!mode && <span className="hidden sm:block w-[92px] text-right shrink-0 text-[14px] font-bold" style={{ color: level.color }}><b className="block text-[19px] leading-tight font-black tabular-nums">{isCounted(product) ? product.totalStock ?? 0 : '?'}</b>{level.label}</span>}

      {mode === 'code' && (fixed ? <Done /> : <QuickInput kind="code" label={`Code de ${product.name}`} onSave={v => onCode(product, v)} />)}
      {mode === 'photo' && (fixed ? <Done /> : (
        <label className="press h-12 px-4 shrink-0 rounded-xl bg-[#FFC107] text-[16px] font-extrabold flex items-center gap-2 cursor-pointer focus-within:ring-2 focus-within:ring-[#0D47A1]"><Camera size={20} />{sending ? 'Envoi...' : 'Photo'}
          <input type="file" accept="image/*" disabled={sending} aria-label={`Photo de ${product.name}`} className="sr-only" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setSending(true); await onPhoto(product, f); setSending(false); }} /></label>
      ))}
      {mode === 'shelf' && (fixed ? <Done /> : suggestion
        ? <button onClick={() => onAccept(product)} className="press h-12 px-5 shrink-0 rounded-xl bg-[#FFC107] text-[16px] font-extrabold">Oui</button>
        : <button onClick={() => onOpen(product)} className="press h-12 px-4 shrink-0 rounded-xl border border-[#C9D5E8] text-[16px] font-extrabold">Choisir</button>)}
      {['price', 'loss'].includes(mode) && !mixed && <QuickInput key={price} kind="price" label={`Prix de ${product.name}`} initial={price ? String(price).replace('.', ',') : ''} onSave={savePrice} />}
      {(!mode || (['price', 'loss'].includes(mode) && mixed)) && (editing
        ? <QuickInput kind="price" autoOpen label={`Prix de ${product.name}`} initial={price ? String(price).replace('.', ',') : ''} onSave={savePrice} onClose={() => setEditing(false)} />
        : <button onClick={() => (mixed ? onOpen(product) : setEditing(true))} aria-label={`Changer le prix de ${product.name}`} className={`press h-12 min-w-[84px] px-2.5 sm:min-w-[96px] sm:px-3 shrink-0 rounded-xl bg-[#F3F6FB] text-[17px] font-black tabular-nums ${price ? '' : 'text-[#A33B00]'}`}>{price ? formatPrice(price) : 'Sans prix'}</button>)}
    </li>
  );
}
