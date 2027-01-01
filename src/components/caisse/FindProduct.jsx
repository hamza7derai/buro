import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useProducts } from '../../hooks/useProducts';
import { flat, searchProducts } from '../../lib/codes';
import { formatPrice, getPrice } from '../../lib/pricing';
import { tierPrice } from '../../lib/services';
import { isCounted } from '../../lib/stock';
import { searchSeries } from '../../lib/stories';
import PromoTag from '../PromoTag';
import Sheet from './Sheet';
import { fieldCls } from './styles';

export const Price = ({ price, oldPrice }) => (oldPrice ? <PromoTag price={price} oldPrice={oldPrice} /> : <span className="text-[17px] font-black tabular-nums shrink-0">{formatPrice(price)}</span>);

// "250", "7,50" or "200-300"
function priceRange(text) {
  const m = text.replace(/\s/g, '').replace(/,/g, '.').match(/^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?)?)?$/);
  if (!m) return null;
  return { from: Number(m[1]), to: Number(m[2] || m[1]) };
}

// By name, brand or code, by price, or both. One tap adds one article; the
// boxes on the left take several at once. `among` = the articles sharing the code
// just typed, until something else is searched.
export default function FindProduct({ initial, among, services, series, onPick, onMany, onService, onSeries, onClose }) {
  const { products, variantBarcodeIndex } = useProducts();
  const [q, setQ] = useState(initial);
  const [price, setPrice] = useState('');
  const [chosen, setChosen] = useState([]);
  const range = priceRange(price);
  const found = useMemo(() => {
    const fits = n => n >= range.from && n <= range.to;
    const list = among && q === initial ? among : searchProducts(q, products);
    return (range ? list.filter(p => fits(getPrice(p).price) || (p.hasVariants && variantBarcodeIndex.some(v => v.productId === p.id && fits(getPrice(p, v).price)))) : list).slice(0, range ? 150 : 40);
  }, [q, products, variantBarcodeIndex, range?.from, range?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const jobs = q.trim() && !range ? services.filter(s => flat(`${s.name} ${s.code || ''}`).includes(flat(q.trim()))) : [];
  const sets = range ? [] : searchSeries(series, q);
  const toggle = p => setChosen(list => (list.some(x => x.id === p.id) ? list.filter(x => x.id !== p.id) : [...list, p]));
  const enter = e => {
    if (e.key !== 'Enter') return;
    if (chosen.length) onMany(chosen);
    else if (jobs.length) onService(jobs[0]);
    else if (sets.length) onSeries(sets[0]);
    else if (found.length) onPick(found[0]);
  };
  return (
    <Sheet title={among ? 'Plusieurs articles ont ce code' : 'Chercher un article'} onClose={onClose} wide>
      <div className="flex gap-2.5">
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={enter} placeholder="Nom, marque ou code" aria-label="Chercher un article" className={`${fieldCls} flex-1 min-w-0`} />
        <input value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.,\s-]/g, ''))} onKeyDown={enter} placeholder="Prix" aria-label="Prix, ou deux prix : 200-300" title="Un prix, ou deux : 200-300" className={`${fieldCls} !w-[104px] sm:!w-[150px] shrink-0`} />
      </div>
      <div className="flex flex-col gap-2 h-[52vh] overflow-y-auto">
        {jobs.map(s => (
          <button key={s.id} onClick={() => onService(s)} className="press shrink-0 rounded-xl bg-[#EAF0FA] px-4 py-2.5 flex items-center gap-4 text-left">
            <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight">{s.name}</span><span className="block text-[14px] font-bold text-[#52617A]">{['Service', s.code].filter(Boolean).join(', ')}</span></span>
            <Price price={tierPrice(s.tiers, 1)} />
          </button>
        ))}
        {sets.map(s => (
          <button key={s.id} onClick={() => onSeries(s)} className="press shrink-0 rounded-xl bg-[#EAF0FA] px-4 py-2.5 flex items-center gap-4 text-left">
            <span className="flex-1 min-w-0"><span className="block text-[17px] font-extrabold leading-tight"><bdi>{s.name}</bdi></span><span className="block text-[14px] font-bold text-[#52617A]">Collection, choisir le titre</span></span>
            <Price price={s.price} />
          </button>
        ))}
        {found.map(p => {
          const on = chosen.some(x => x.id === p.id);
          return (
            <div key={p.id} className={`shrink-0 rounded-xl flex items-stretch ${on ? 'bg-[#FFF1C2]' : 'bg-[#F3F6FB]'}`}>
              <button role="checkbox" aria-checked={on} aria-label={`Choisir ${p.name}`} onClick={() => toggle(p)} className="press shrink-0 w-14 grid place-items-center"><span className={`w-7 h-7 rounded-lg grid place-items-center border-2 ${on ? 'bg-[#FFC107] border-[#FFC107]' : 'bg-white border-[#8393AC]'}`}>{on && <Check size={19} strokeWidth={3.5} />}</span></button>
              <button onClick={() => (chosen.length ? toggle(p) : onPick(p))} className="press flex-1 min-w-0 min-h-[56px] pr-4 py-2.5 flex items-center gap-4 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block text-[17px] font-extrabold leading-tight"><bdi>{p.name}</bdi></span>
                  <span className="block text-[14px] font-bold text-[#52617A]">{[p.codes?.[0] || p.barcode, isCounted(p) ? `${p.totalStock ?? 0} en stock` : 'à compter'].filter(Boolean).join(', ')}</span>
                </span>
                <Price {...getPrice(p)} />
              </button>
            </div>
          );
        })}
        {!found.length && !jobs.length && !sets.length && <p className="text-[16px] font-bold text-[#52617A] py-4">Aucun article trouvé.</p>}
      </div>
      {chosen.length > 0 && (
        <div className="flex gap-2.5">
          <button onClick={() => setChosen([])} className="press h-14 px-4 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">Décocher</button>
          <button onClick={() => onMany(chosen)} className="press flex-1 h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black">Ajouter {chosen.length} article{chosen.length > 1 ? 's' : ''}</button>
        </div>
      )}
    </Sheet>
  );
}
