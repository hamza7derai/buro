import { useState } from 'react';
import { BookOpen, Check, ChevronDown, Minus, Plus } from 'lucide-react';
import CachedImage from '../CachedImage';

export const h1 = 'hidden lg:block text-[40px] font-black leading-tight tracking-tight';
export const h2 = 'text-[20px] lg:text-[22px] font-black leading-tight';
export const primary = 'press min-h-[56px] px-6 rounded-2xl bg-[#FFC107] text-[#14213D] text-[18px] font-black flex items-center justify-center gap-2.5 text-center disabled:opacity-50';
export const blueBtn = 'press min-h-[50px] px-5 rounded-2xl bg-[#0D47A1] text-white text-[17px] font-black flex items-center justify-center gap-2.5 text-center';
export const lineBtn = 'press min-h-[50px] px-5 rounded-2xl border-2 border-blue text-blue text-[17px] font-extrabold flex items-center justify-center gap-2.5 text-center';
export const field = 'h-14 w-full min-w-0 rounded-[15px] border-2 border-[#C9D5E8] bg-white px-4 text-[18px] font-bold text-txt-1 placeholder:text-txt-3 placeholder:font-semibold outline-none focus:border-blue';
export const label = 'flex flex-col gap-1.5 text-[16px] font-bold';
export const note = 'bg-blue-light rounded-2xl px-4 py-3.5 text-[16px] font-bold leading-snug';
export const bar = 'sticky bottom-0 z-20 bg-white border-t border-bord px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]';
export const out = { target: '_blank', rel: 'noopener noreferrer' };

// `fill`: a square photo of one book fills a portrait frame, its white sides are cut.
export function Picture({ src, book = false, fill = false, className = '' }) {
  return src
    ? <CachedImage src={src} alt="" className={`shrink-0 ${fill ? 'object-cover' : 'object-contain'} bg-white rounded-xl ${className}`} />
    : <span className={`shrink-0 rounded-xl bg-blue-light text-blue grid place-items-center ${className}`} aria-hidden="true">{book ? <BookOpen size={24} /> : <span className="w-5 h-5 rounded-md border-2 border-current opacity-60" />}</span>;
}

export function Stepper({ value, onChange, min = 1, max = 999, name = '', small = false }) {
  const b = `press ${small ? 'w-11 h-11' : 'w-[50px] h-[50px]'} shrink-0 rounded-[13px] bg-white text-blue grid place-items-center disabled:opacity-40`;
  return (
    <div className="flex items-center gap-0.5 bg-blue-light rounded-2xl p-1 w-fit">
      <button type="button" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Un de moins ${name}`.trim()} className={b}><Minus size={23} strokeWidth={3} /></button>
      <span aria-live="polite" className="min-w-[38px] text-center text-[20px] font-black tabular-nums">{value}</span>
      <button type="button" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Un de plus ${name}`.trim()} className={b}><Plus size={23} strokeWidth={3} /></button>
    </div>
  );
}

// Turns green for a moment, so it is clear that the article is in the cart.
export function AddButton({ onAdd, name }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { onAdd(); setDone(true); setTimeout(() => setDone(false), 1200); }} aria-label={`Ajouter ${name} au panier`} className={`press w-[50px] h-[50px] shrink-0 rounded-[15px] grid place-items-center ${done ? 'bg-success text-white' : 'bg-[#FFC107] text-[#14213D]'}`}>
      {done ? <Check size={25} strokeWidth={3} /> : <Plus size={25} strokeWidth={2.8} />}
    </button>
  );
}

// A list to choose from, the phone's own. `options`: [value, text].
export function Choice({ label: text, value, options, onChange, className = '' }) {
  return (
    <label className={`relative min-w-0 block ${className}`}>
      <span className="absolute left-4 top-2 text-[14px] font-bold text-txt-2 pointer-events-none">{text}</span>
      <select aria-label={text} value={value} onChange={e => onChange(e.target.value)} className="h-[66px] w-full min-w-0 appearance-none rounded-[16px] border-2 border-[#C9D5E8] bg-white pl-4 pr-9 pt-5 text-[18px] font-black text-txt-1 truncate outline-none focus:border-blue">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <ChevronDown size={20} strokeWidth={3} aria-hidden="true" className="absolute right-3 bottom-[15px] text-blue pointer-events-none" />
    </label>
  );
}
