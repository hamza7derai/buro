import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Sheet({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="caisse-sheet fixed inset-0 z-[60] bg-[#14213D]/50 flex items-end md:items-center justify-center" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className={`sheet-up bg-white text-[#14213D] w-full ${wide ? 'md:max-w-[680px]' : 'md:max-w-[480px]'} max-h-[92dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl p-5 flex flex-col gap-4`}>
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-[23px] font-black leading-tight">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="press w-11 h-11 shrink-0 rounded-xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><X size={22} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}
