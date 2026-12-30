import { useState, useRef } from 'react';
import { Camera, ChevronDown, X, Search } from 'lucide-react';
import Thumb from './Thumb';
import { searchProducts } from '../lib/codes';

export const inputCls = 'h-[52px] w-full min-w-0 rounded-xl border border-[#C9D5E8] bg-white px-4 text-[17px] font-bold text-[#14213D] placeholder:font-semibold placeholder:text-[#52617A] outline-none focus:border-[#0D47A1] disabled:opacity-50';

// With `summary`, the section can be closed and says in one line what it holds.
export function Section({ title, children, summary, id, startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  const folds = summary !== undefined;
  return (
    <section id={id} className="bg-white rounded-2xl p-4 md:p-5 text-[#14213D] scroll-mt-3">
      {folds ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="press w-full min-h-11 flex items-center gap-3 text-left">
          <span className="flex-1 min-w-0"><span className="block text-[19px] font-black leading-tight">{title}</span>{!open && <span className="block text-[15px] font-bold text-[#52617A] truncate"><bdi>{summary}</bdi></span>}</span>
          <ChevronDown size={22} className={`shrink-0 text-[#52617A] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : title && <h2 className="text-[19px] font-black leading-tight">{title}</h2>}
      {(!folds || open) && <div className={`flex flex-col gap-4 ${title ? 'mt-3.5' : ''}`}>{children}</div>}
    </section>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div className="flex-1 min-w-0">
      <label className="text-[15px] font-bold text-[#52617A] block mb-1">{label}</label>
      {children}
      {hint && <p className="text-[14px] font-bold text-[#52617A] mt-1">{hint}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return <label className="min-h-11 flex items-center gap-3 text-[16px] font-extrabold text-[#14213D] cursor-pointer select-none"><input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} className="w-6 h-6 shrink-0 accent-[#0D47A1]" />{label}</label>;
}

export function Pill({ active, onClick, children, danger }) {
  return <button type="button" aria-pressed={!!active} onClick={onClick} className={`press min-h-11 px-4 rounded-xl text-[16px] font-extrabold ${active ? (danger ? 'bg-[#B3261E] text-white' : 'bg-[#0D47A1] text-white') : 'bg-[#EAF0FA] text-[#14213D]'}`}>{children}</button>;
}

export function ChipInput({ values, onAdd, onRemove, placeholder, label }) {
  const [text, setText] = useState('');
  function submit() {
    const v = text.trim();
    if (!v) return;
    onAdd(v);
    setText('');
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C9D5E8] px-2 py-1 focus-within:border-[#0D47A1]">
      {values.map((v, i) => (
        <span key={i} className="flex items-center rounded-xl bg-[#EAF0FA] pl-3 text-[16px] font-extrabold text-[#14213D]"><bdi className="break-all">{v}</bdi>
          <button type="button" onClick={() => onRemove(i)} aria-label={`Enlever ${v}`} className="press w-10 h-10 grid place-items-center text-[#52617A]"><X size={17} /></button>
        </span>
      ))}
      <input value={text} onChange={e => setText(e.target.value)} onBlur={submit} aria-label={label || placeholder} autoComplete="off" autoCapitalize="off"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        placeholder={placeholder} className="flex-1 min-w-[120px] h-10 bg-transparent px-2 text-[16px] font-bold text-[#14213D] outline-none placeholder:font-semibold placeholder:text-[#52617A]" />
    </div>
  );
}

export function Dropzone({ src, onFile, uploading, progress, large, onRemove }) {
  const inputRef = useRef(null);
  function handleDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  }
  if (src) {
    return (
      <div className={`relative rounded-xl overflow-hidden border border-[#C9D5E8] bg-white ${large ? 'h-48' : 'h-24'}`}>
        <img src={src} alt="" className="w-full h-full object-contain" />
        {onRemove && (
          <button type="button" onClick={onRemove} className="absolute top-1.5 right-1.5 w-9 h-9 rounded-full bg-[#14213D]/80 text-white flex items-center justify-center hover:bg-black/80">
            <X size={13} />
          </button>
        )}
      </div>
    );
  }
  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDrop={handleDrop}
      onDragOver={e => e.preventDefault()}
      className={`rounded-xl border-2 border-dashed border-[#C9D5E8] hover:border-[#0D47A1] bg-[#F3F6FB] flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors ${large ? 'h-48' : 'h-24'}`}
    >
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
      {uploading ? (
        <span className="text-[15px] font-extrabold text-[#52617A]">{progress}%</span>
      ) : (
        <>
          <Camera size={large ? 26 : 18} strokeWidth={1.5} className="text-[#0D47A1]" />
          {large && <span className="text-[15px] font-bold text-[#52617A] text-center px-4">Ajouter une photo</span>}
        </>
      )}
    </div>
  );
}

export function ProductPicker({ allProducts, excludeId, selectedIds, hideIds = [], onAdd, onRemove, placeholder }) {
  const [search, setSearch] = useState('');
  const matches = search.trim()
    ? searchProducts(search, allProducts).filter(p => p.id !== excludeId && !selectedIds.includes(p.id) && !hideIds.includes(p.id)).slice(0, 6)
    : [];
  const selected = allProducts.filter(p => selectedIds.includes(p.id));
  return (
    <div>
      <div className="relative">
        <div className="flex items-center gap-2 h-[52px] border border-[#C9D5E8] rounded-xl px-4">
          <Search size={15} className="text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={placeholder}
            className="flex-1 bg-transparent text-[16px] font-bold text-[#14213D] outline-none placeholder:text-[#52617A]"
          />
        </div>
        {matches.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-10 max-h-[200px] overflow-y-auto">
            {matches.map(p => (
              <div
                key={p.id}
                onClick={() => { onAdd(p.id); setSearch(''); }}
                className="px-4 min-h-11 flex items-center text-[16px] font-bold text-[#14213D] cursor-pointer hover:bg-[#F3F6FB] border-b border-gray-100 last:border-b-0"
              >
                {p.name}
              </div>
            ))}
          </div>
        )}
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {selected.map(p => (
            <span key={p.id} className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-xl pl-1.5 text-[15px] font-bold text-[#14213D]">
              <Thumb src={p.mainImage} className="w-5 h-5" />
              {p.name}
              <button type="button" onClick={() => onRemove(p.id)} aria-label={`Enlever ${p.name}`} className="press w-10 h-10 shrink-0 grid place-items-center text-[#52617A]"><X size={17} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
