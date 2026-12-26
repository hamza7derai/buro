import { useState } from 'react';
import { digits, toNumber } from '../../lib/productSmart';

const show = n => (n || n === 0 ? String(n).replace('.', ',') : '');

// A number field that keeps what is being typed ("12,") and gives back a number.
export default function Num({ value, onChange, label, whole = false, className = '', ...rest }) {
  const [text, setText] = useState(null);
  return (
    <input
      inputMode={whole ? 'numeric' : 'decimal'} aria-label={label} autoComplete="off" value={text ?? show(value)}
      onFocus={e => e.target.select()} onBlur={() => setText(null)}
      onChange={e => { const t = whole ? e.target.value.replace(/\D/g, '').slice(0, 5) : digits(e.target.value); setText(t); onChange(t === '' ? null : toNumber(t)); }}
      className={`h-11 w-full min-w-0 rounded-[10px] border border-[#C9D5E8] bg-white px-2.5 text-[#14213D] text-right text-[17px] font-extrabold tabular-nums outline-none focus:border-[#0D47A1] ${className}`} {...rest}
    />
  );
}
