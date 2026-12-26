import { useMemo, useState } from 'react';
import { ScanBarcode } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { searchProducts } from '../../lib/codes';
import { byHisCode } from '../../lib/purchases';
import { formatPrice } from '../../lib/pricing';
import ScanButton from '../ScanButton';
import Thumb from '../Thumb';

// One field for a scan, the supplier's own code, a short code or a name.
export default function AddArticle({ supplierId, onAdd, onNew, inputRef }) {
  const { products, costs, findCode } = useProducts();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const typed = q.trim();
  const found = useMemo(() => (typed.length > 1 ? searchProducts(typed, products).slice(0, 8) : []), [typed, products]);

  const done = fn => { setQ(''); setAt(0); fn(); };
  function enter(value) {
    const code = value.trim();
    if (!code) return;
    const his = supplierId && byHisCode(code, costs, supplierId);
    const mine = his && products.find(p => p.id === his);
    if (mine) { done(() => onAdd({ product: mine, code })); return; }
    const hit = findCode(code);
    if (hit) { done(() => onAdd({ product: hit.product, variant: hit.variant, qty: hit.lot?.quantity })); return; }
    const list = searchProducts(code, products).slice(0, 8);
    if (list[at] && !/^\d{8,}$/.test(code)) done(() => onAdd({ product: list[at] }));
    else done(() => onNew(code));
  }

  return (
    <div className="relative">
      <form onSubmit={e => { e.preventDefault(); enter(q); }} className="h-[60px] rounded-2xl border-2 border-[#0D47A1] bg-white pl-4 pr-2 flex items-center gap-3">
        <ScanBarcode size={26} className="shrink-0 text-[#0D47A1]" aria-hidden="true" />
        <input ref={inputRef} value={q} onChange={e => { setQ(e.target.value); setAt(0); }} aria-label="Ajouter un article" placeholder="Scanner, code du fournisseur ou nom" autoComplete="off" autoCapitalize="off" dir="auto"
          onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, Math.min(found.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); } if (e.key === 'Escape') setQ(''); }}
          className="flex-1 min-w-0 h-12 bg-transparent text-[18px] font-bold placeholder:text-[#52617A] placeholder:font-semibold" style={{ outline: 'none' }} />
        <ScanButton onCode={enter} />
      </form>
      {typed.length > 1 && (
        <div className="absolute inset-x-0 top-full mt-1.5 z-20 bg-white rounded-2xl border border-[#C9D5E8] shadow-xl max-h-[60vh] overflow-y-auto p-1.5">
          {found.map((p, i) => (
            <button key={p.id} onClick={() => done(() => onAdd({ product: p }))} className={`w-full min-h-14 px-3 py-1.5 rounded-xl flex items-center gap-3 text-left hover:bg-[#F3F6FB] ${i === at ? 'bg-[#EAF0FA]' : ''}`}>
              <Thumb src={p.mainImage} className="w-10 h-10" />
              <span className="flex-1 min-w-0 text-[16px] font-extrabold leading-tight"><bdi>{p.name}</bdi></span>
              <span className="text-[15px] font-black tabular-nums shrink-0">{p.basePriceSell ? formatPrice(p.basePriceSell) : 'Sans prix'}</span>
            </button>
          ))}
          <button onClick={() => done(() => onNew(typed))} className="w-full min-h-14 px-3 rounded-xl text-left text-[16px] font-extrabold text-[#0D47A1] hover:bg-[#F3F6FB]">Nouvel article « <bdi>{typed}</bdi> »</button>
        </div>
      )}
    </div>
  );
}
