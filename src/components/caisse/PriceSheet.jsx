import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useProducts } from '../../hooks/useProducts';
import { formatPrice } from '../../lib/pricing';
import { betterDeal, sortTiers } from '../../lib/services';
import Sheet from './Sheet';
import { fieldCls, labelCls } from './styles';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;

// One line of this sale: its price, and for a service what it is ("Rapport, relié").
// The product or the service itself doesn't change.
export default function PriceSheet({ line, onSave, onClose }) {
  const { isAdmin } = useAuth();
  const { getCost } = useProducts();
  const [price, setPrice] = useState(line.priceTyped ? String(line.priceSell).replace('.', ',') : '');
  const [note, setNote] = useState(line.note || '');
  const typed = price.trim() !== '' && num(price) > 0;
  const cost = isAdmin ? getCost({ id: line.serviceId || line.productId }, line.variantId ? { id: line.variantId } : null) * (line.units || 1) : 0;
  const deal = line.tiers && !typed && betterDeal(line.tiers, line.qty);

  function save(e) {
    e.preventDefault();
    onSave({ price: typed ? num(price) : null, note: note.trim() });
  }

  return (
    <Sheet title={line.name} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        {line.tiers && (
          <ul className="bg-[#F3F6FB] rounded-2xl px-4">
            {sortTiers(line.tiers).map((t, i, all) => (
              <li key={t.from} className="py-2.5 flex justify-between text-[17px] font-bold border-t border-[#DDE5F1] first:border-0"><span>{all[i + 1] ? `${t.from} à ${all[i + 1].from - 1}` : `${t.from} et plus`}</span><b className="font-black tabular-nums">{formatPrice(t.price)}</b></li>
            ))}
          </ul>
        )}
        {deal && <p className="bg-[#FFF1C2] rounded-xl px-4 py-3 text-[16px] font-extrabold">{deal.qty} coûtent moins cher : {formatPrice(deal.total)}</p>}
        <label className={labelCls}>Prix pour cette vente (DH)<input autoFocus inputMode="decimal" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={String(line.usualPrice).replace('.', ',')} className={fieldCls} /></label>
        {typed && cost > 0 && num(price) < cost && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Sous le prix d'achat ({formatPrice(cost)})</p>}
        {line.serviceId && <label className={labelCls}>Précision sur le ticket<input value={note} maxLength={40} onChange={e => setNote(e.target.value)} placeholder="A3, recto verso..." className={fieldCls} /></label>}
        <button className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black">Valider</button>
        {line.priceTyped && <button type="button" onClick={() => onSave({ price: null, note: note.trim() })} className="press min-h-12 text-[16px] font-extrabold text-[#0D47A1]">Remettre le prix normal</button>}
      </form>
    </Sheet>
  );
}
