import { useState } from 'react';
import Sheet from './Sheet';
import { fieldCls } from './styles';
import { flat } from '../../lib/codes';
import { formatPrice, getPrice } from '../../lib/pricing';
import { isCounted } from '../../lib/stock';
import { packOf, titlesOf } from '../../lib/stories';

const Taken = ({ n }) => (n ? <span className="shrink-0 min-w-8 h-8 px-2 rounded-lg bg-[#1B6B3A] text-white text-[16px] font-black grid place-items-center">{n}</span> : null);

// Which title was taken? Stays open: a parent often takes several.
export default function StoryPicker({ series, products, onTitle, onPack, onClose }) {
  const [q, setQ] = useState('');
  const [taken, setTaken] = useState({});
  const titles = titlesOf(series, products);
  const pack = packOf(series, titles);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const list = titles.filter(t => words.every(w => flat(`${t.n} ${t.title}`).includes(w)));
  const count = Object.values(taken).reduce((s, n) => s + n, 0);
  const take = (key, fn) => { fn(); setTaken(x => ({ ...x, [key]: (x[key] || 0) + 1 })); setQ(''); };
  return (
    <Sheet title={series.name} onClose={onClose} wide>
      {pack && (
        <button onClick={() => take('pack', onPack)} className="press min-h-16 rounded-2xl bg-[#FFF1C2] px-4 py-2.5 flex items-center gap-3 text-left">
          <Taken n={taken.pack} /><span className="flex-1"><span className="block text-[18px] font-black leading-tight">Le pack complet</span><span className="block text-[14px] font-bold text-[#52617A]">Un de chaque, {pack.count} livres</span></span>
          <span className="text-[19px] font-black tabular-nums">{formatPrice(pack.price)}</span>
        </button>
      )}
      {titles.length > 6 && <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && list.length) take(list[0].p.id, () => onTitle(list[0].p)); }} placeholder="Numéro ou titre" aria-label="Numéro ou titre" dir="auto" className={`${fieldCls} shrink-0`} />}
      <div className="flex flex-col gap-2 h-[44vh] overflow-y-auto">
        {list.map(t => (
          <button key={t.p.id} onClick={() => take(t.p.id, () => onTitle(t.p))} className="press shrink-0 min-h-14 rounded-xl bg-[#F3F6FB] px-4 py-2 flex items-center gap-3 text-left">
            <Taken n={taken[t.p.id]} />
            {t.n > 0 && <span className="w-7 shrink-0 text-[16px] font-black text-[#0D47A1] tabular-nums">{t.n}</span>}
            <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{t.title}</bdi></span><span className={`block text-[14px] font-bold ${isCounted(t.p) && t.out ? 'text-[#B3261E]' : 'text-[#52617A]'}`}>{isCounted(t.p) ? `${t.p.totalStock ?? 0} en stock` : 'à compter'}</span></span>
            <span className="text-[17px] font-black tabular-nums shrink-0">{formatPrice(getPrice(t.p).price)}</span>
          </button>
        ))}
        {!list.length && <p className="text-[16px] font-bold text-[#52617A] py-4">Aucun titre trouvé.</p>}
      </div>
      <button onClick={onClose} className="press h-14 shrink-0 rounded-2xl bg-[#FFC107] text-[18px] font-black">{count ? `Terminé, ${count} dans la vente` : 'Fermer'}</button>
    </Sheet>
  );
}
