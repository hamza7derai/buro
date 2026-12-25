import { Search } from 'lucide-react';
import ScanButton from './ScanButton';

export default function SearchField({ value, onChange, onCode, placeholder = 'Nom ou code', inputRef, framed = false }) {
  return (
    <form
      onSubmit={e => { e.preventDefault(); if (value.trim()) onCode(value.trim()); }}
      className={`flex items-center gap-2.5 bg-white rounded-xl pl-3.5 pr-1.5 h-14 ${framed ? 'border-2 border-[#0D47A1]' : ''}`}
    >
      <Search size={22} className="text-[#0D47A1] shrink-0" aria-hidden="true" />
      <input
        ref={inputRef}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        enterKeyHint="search"
        className="flex-1 min-w-0 h-11 bg-transparent text-[18px] font-bold text-[#14213D] placeholder:text-[#52617A] placeholder:font-semibold"
        style={{ outline: 'none' }}
      />
      <ScanButton onCode={onCode} />
    </form>
  );
}
