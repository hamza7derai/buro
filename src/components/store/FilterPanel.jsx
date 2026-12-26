import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';

// Collapsible labeled section used inside the filter panel body.
export function FilterSection({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-bord pb-4 last:border-b-0 last:pb-0">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between min-h-11 mb-1"
      >
        <span className="text-[17px] font-black text-txt-1">{title}</span>
        <ChevronDown size={16} className={`text-txt-2 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="flex flex-col gap-2.5">{children}</div>}
    </div>
  );
}

// Bottom sheets close on a downward swipe past this distance (px).
const SWIPE_CLOSE_THRESHOLD = 100;

// Right-side panel on desktop (1024px+), bottom sheet on mobile — both with an overlay.
export default function FilterPanel({ open, onClose, onReset, resultCount, resultLabel = 'produits', children }) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStartYRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prevOverflow; };
  }, [open]);

  if (!open) return null;

  function handleDragStart(e) {
    dragStartYRef.current = e.touches[0].clientY;
    setDragging(true);
  }
  function handleDragMove(e) {
    const delta = e.touches[0].clientY - dragStartYRef.current;
    if (delta > 0) setDragY(delta);
  }
  function handleDragEnd() {
    setDragging(false);
    if (dragY > SWIPE_CLOSE_THRESHOLD) onClose();
    setDragY(0);
  }

  // In document.body: a page that is moved by an animation would otherwise hold it.
  return createPortal(
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end lg:items-stretch justify-center lg:justify-end" onClick={onClose}>
      <div
        className="filter-panel-anim bg-white w-full lg:w-[400px] h-[80vh] lg:h-full rounded-t-2xl lg:rounded-none flex flex-col shadow-2xl"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, transition: dragging ? 'none' : 'transform 0.2s ease-out' }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="lg:hidden flex justify-center pt-2.5 pb-1 shrink-0 touch-none"
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
        >
          <span className="w-12 h-1.5 rounded-full bg-bord" />
        </div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-bord shrink-0">
          <h2 className="text-[22px] font-black text-txt-1">Filtres</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-11 h-11 rounded-xl bg-surface-2 flex items-center justify-center text-txt-2"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {children}
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-bord shrink-0 bg-white">
          <button type="button" onClick={onReset} className="min-h-11 text-[16px] font-extrabold text-blue shrink-0">
            Tout enlever
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 max-w-[240px] bg-[#FFC107] text-[17px] font-black h-[52px] rounded-xl hover:opacity-90 transition-opacity"
          >
            Voir {resultCount} {resultLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
