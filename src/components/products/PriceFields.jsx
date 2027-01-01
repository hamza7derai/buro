import { useState } from 'react';
import { formatPrice } from '../../lib/pricing';
import { buyPrice } from '../../lib/productCosts';
import { changePrice, digits, toNumber } from '../../lib/productSmart';
import { fieldCls, labelCls } from '../caisse/styles';

const text = n => String(Math.round(n * 100) / 100).replace('.', ',');
const chip = 'press min-h-11 px-3 rounded-xl bg-[#EAF0FA] text-[#0D47A1] text-[15px] font-extrabold';

// Prices the way they come on a supplier's invoice: his price, his discount, and
// the buy price they give. `value`: { price, list, discount, cost }, as typed.
export default function PriceFields({ value, onChange, admin, ready = true, mixed = false, noPrice = false, autoFocus = false, children }) {
  const [percent, setPercent] = useState('');
  const { price, list, discount, cost } = value;
  const p = toNumber(price), l = toNumber(list), c = toNumber(cost);
  const set = data => onChange({ ...value, ...data });
  const supplier = (nextList, nextDiscount) => {
    const a = toNumber(nextList);
    const d = Math.min(100, toNumber(nextDiscount) || 0);
    set({ list: nextList, discount: nextDiscount, ...(a > 0 && { cost: text(buyPrice(a, d)) }) });
  };
  const plus = n => set({ price: text(changePrice(c, { mode: 'percent', value: n, round: 0.5 })) });

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {noPrice ? null : mixed ? <p className="text-[16px] font-bold self-end pb-3">Prix différent selon la couleur : ouvrez « Couleurs et tailles ».</p>
          : <label className={labelCls}>Prix de vente (DH)<input data-step inputMode="decimal" value={price} onChange={e => set({ price: digits(e.target.value) })} autoFocus={autoFocus} autoComplete="off" className={fieldCls} /></label>}
        {children}
      </div>
      {admin && (
        <fieldset disabled={!ready} className="bg-[#F3F6FB] rounded-2xl p-3.5 grid grid-cols-[1.25fr_1fr_1.1fr] gap-2.5 min-w-0">
          <legend className="sr-only">Achat</legend>
          <label className={`${labelCls} justify-end`}>Prix fournisseur<input data-step inputMode="decimal" value={list} onChange={e => supplier(digits(e.target.value), discount)} autoComplete="off" className={`${fieldCls} !px-3`} /></label>
          <label className={`${labelCls} justify-end`}>Remise %<input data-step inputMode="decimal" value={discount} onChange={e => supplier(list, digits(e.target.value))} autoComplete="off" className={`${fieldCls} !px-3`} /></label>
          <label className={`${labelCls} justify-end`}>Prix d'achat<input data-step inputMode="decimal" value={cost} onChange={e => set({ cost: digits(e.target.value), list: '', discount: '' })} autoComplete="off" className={`${fieldCls} !px-3`} /></label>
        </fieldset>
      )}
      {admin && !mixed && (l > 0 || c > 0) && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Propositions">
          {l > 0 && l !== p && <button type="button" onClick={() => set({ price: text(l) })} className={chip}>Vendre à {formatPrice(l)}</button>}
          {c > 0 && <span className="text-[15px] font-bold text-[#52617A]">Achat +</span>}
          {c > 0 && [20, 30, 50].map(n => <button type="button" key={n} onClick={() => plus(n)} className={chip}>{n}%</button>)}
          {c > 0 && <input inputMode="decimal" value={percent} onChange={e => { const v = digits(e.target.value); setPercent(v); if (toNumber(v) > 0) plus(toNumber(v)); }} placeholder="Autre" aria-label="Autre pourcentage" autoComplete="off" className="h-11 w-[78px] rounded-xl border border-[#C9D5E8] px-3 text-[15px] font-extrabold outline-none focus:border-[#0D47A1]" />}
        </div>
      )}
      {admin && !mixed && p > 0 && c > 0 && <p className={`text-[16px] font-extrabold ${p < c ? 'text-[#B3261E]' : 'text-[#52617A]'}`}>{p < c ? `Vous perdez ${formatPrice(c - p)} par article` : `Bénéfice ${formatPrice(p - c)}, soit ${Math.round((p - c) / p * 100)}% du prix de vente`}</p>}
    </div>
  );
}
