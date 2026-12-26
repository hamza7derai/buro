import { memo } from 'react';
import { Check, X } from 'lucide-react';
import { useShelfText, NO_SHELF } from '../../hooks/useShelfText';
import { formatPrice } from '../../lib/pricing';
import { cents, lineTotal, unitCost } from '../../lib/purchases';
import Num from './Num';

export const COLS = 'xl:grid-cols-[minmax(120px,.8fr)_minmax(180px,3fr)_78px_90px_66px_82px_104px_94px_36px]';
export const money = n => cents(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const cap = 'block text-left xl:hidden text-[14px] font-bold text-[#52617A]';
const act = 'press min-h-11 px-3.5 rounded-xl text-[15px] font-extrabold';

// One article of the bon. On a phone the columns become a small card.
export default memo(function ArrivalRow({ line, name, product, count, sell, sellBefore, mixed, costBefore, better, usual, back, locked, onChange, onRemove, onPick, onNew, onKey }) {
  const shelfText = useShelfText();
  const cost = unitCost(line);
  const linked = line.productId && !line.check;
  const got = count?.got;
  const missing = got != null && got < (line.qty || 0);
  const set = data => onChange(line.key, data);
  const changed = !back && sellBefore > 0 && !mixed && cents(sell) !== cents(sellBefore);
  const loss = !back && linked && !mixed && sell > 0 && cost > 0 && sell < cost;
  const place = line.isNew && shelfText({ ...NO_SHELF, ...line.place });
  return (
    <div data-row={line.key} onKeyDown={onKey} className={`relative grid grid-cols-3 ${COLS} gap-x-2 gap-y-2 items-start xl:items-center px-4 xl:px-5 py-3 xl:py-1.5 border-t border-[#E4EAF4] ${linked ? '' : 'bg-[#FFF8E1]'}`}>
      <div className="order-1 xl:order-none col-span-3 xl:col-span-1 pr-12 xl:pr-0 text-[15px] xl:text-[14px] font-bold tabular-nums text-[#52617A] break-all empty:hidden xl:empty:block">{line.code}</div>
      <div className="order-2 xl:order-none col-span-3 xl:col-span-1 min-w-0 py-0.5 pr-10 xl:pr-0">
        {line.isNew && !locked
          ? <input data-step dir="auto" value={line.name} onChange={e => set({ name: e.target.value })} aria-label="Nom du nouvel article" placeholder="Nom de l'article" autoComplete="off" className="h-11 w-full rounded-[10px] border border-[#C9D5E8] bg-white px-3 text-[17px] font-extrabold outline-none focus:border-[#0D47A1]" />
          : <div className="text-[17px] font-extrabold leading-snug"><bdi>{name ?? line.name}</bdi></div>}
        {(line.isNew || line.wasNew) && <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[14px] font-bold text-[#52617A]"><span className="px-2 py-0.5 rounded-md bg-[#0D47A1] text-white text-[13px] font-extrabold">Nouveau</span><bdi>{place}</bdi></div>}
        {line.check && product && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="basis-full text-[15px] font-bold">C'est bien <bdi className="font-black">{product.name}</bdi> ?</span>
            <button onClick={() => set({ check: false })} className={`${act} bg-[#0D47A1] text-white`}>Oui</button>
            <button onClick={() => onPick(line)} className={`${act} bg-white border border-[#C9D5E8]`}>Un autre</button>
            <button onClick={() => onNew(line)} className={`${act} bg-white border border-[#C9D5E8]`}>Nouvel article</button>
          </div>
        )}
        {!line.productId && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button onClick={() => onPick(line)} className={`${act} bg-[#0D47A1] text-white`}>Choisir le produit</button>
            {!back && <button onClick={() => onNew(line)} className={`${act} bg-white border border-[#C9D5E8]`}>Nouvel article</button>}
          </div>
        )}
        {better && !locked && <div className="mt-0.5 text-[14px] font-extrabold text-[#A33B00]">{better.cost > 0 ? <>Moins cher chez <bdi>{better.supplier.name}</bdi> : {money(better.cost)}</> : <>C'est un article de <bdi>{better.supplier.name}</bdi></>}</div>}
      </div>
      <label className="order-3 xl:order-none min-w-0"><span className={cap}>Quantité</span>
        {locked ? <div className="text-right text-[17px] font-extrabold tabular-nums">{line.qty}</div> : <Num data-step="qty" whole label="Quantité" value={line.qty} onChange={qty => set({ qty })} className={line.qty > 0 ? '' : '!border-[#A33B00]'} />}
        {missing ? <span className="block text-right text-[14px] font-extrabold text-[#B3261E]">reçu {got}</span> : count?.ok && !locked && <span className="flex justify-end items-center gap-1 text-[14px] font-extrabold text-[#1B6B3A]"><Check size={15} strokeWidth={3.5} />{got > line.qty ? `reçu ${got}` : 'compté'}</span>}
      </label>
      <label className="order-4 xl:order-none min-w-0"><span className={cap}>Son prix</span>{locked ? <div className="text-right text-[17px] font-bold tabular-nums">{money(line.listPrice || 0)}</div> : <Num data-step label="Son prix" value={line.listPrice} onChange={v => set({ listPrice: v || 0 })} />}</label>
      <label className="order-5 xl:order-none min-w-0"><span className={cap}>Remise %</span>{locked ? <div className="text-right text-[17px] font-bold tabular-nums">{line.discount || 0}%</div> : <Num data-step label="Remise" value={line.discount} onChange={v => set({ discount: Math.min(100, v || 0) })} className={usual != null && (line.discount || 0) !== usual ? '!bg-[#FFF1C2]' : ''} />}</label>
      <div className="order-6 xl:order-none text-right"><span className={cap}>Achat</span><span className="text-[16px] font-bold tabular-nums">{money(cost)}</span>{costBefore > 0 && cost > 0 && Math.abs(costBefore - cost) > 0.011 && <span className={`block text-[14px] font-extrabold ${cost > costBefore ? 'text-[#A33B00]' : 'text-[#1B6B3A]'}`}>avant {money(costBefore)}</span>}</div>
      <div className="order-8 xl:order-none text-right"><span className={cap}>Total</span><span className="text-[17px] font-black tabular-nums">{money(lineTotal(line))}</span></div>
      <div className="order-7 xl:order-none text-right min-w-0">{!back && <><span className={cap}>Vous vendez</span>
        {mixed ? <span className="text-[14px] font-bold text-[#52617A]">par couleur</span>
          : locked ? <span className="text-[17px] font-black tabular-nums">{money(sell)}</span>
            : <Num data-step label="Vous vendez" value={sell || null} onChange={v => set({ sell: v })} className={loss ? '!bg-[#FBE3E1]' : changed ? '!bg-[#FFF1C2]' : ''} />}
        {loss && <span className="block text-[14px] font-extrabold text-[#B3261E]">à perte</span>}
        {changed && !locked && <button onClick={() => set({ sell: sellBefore })} title="Garder l'ancien prix" aria-label={`Garder l'ancien prix ${formatPrice(sellBefore)}`} className="min-h-6 text-[14px] font-extrabold text-[#8A3200] underline">avant {money(sellBefore)}</button>}</>}
      </div>
      <div className="absolute right-1.5 top-1.5 xl:static text-right">{!locked && <button onClick={() => onRemove(line.key)} aria-label={`Retirer ${line.name || 'la ligne'}`} className="press w-11 h-11 xl:w-9 rounded-xl text-[#52617A] inline-grid place-items-center"><X size={20} /></button>}</div>
    </div>
  );
});
