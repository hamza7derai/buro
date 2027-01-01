import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import ScanButton from '../ScanButton';
import { ProductPicker, Toggle, inputCls } from '../FormUI';
import { labelCls } from '../caisse/styles';
import { insideSum, isMade, madeCost, madeStock } from '../../lib/compose';
import { formatPrice } from '../../lib/pricing';
import { toNumber } from '../../lib/productSmart';

export const kindOfPack = p => (p.madeOf?.length ? 'made' : p.pieces?.length ? 'pieces' : p.setParts?.length ? 'set' : '');
const KINDS = [
  ['', 'Non', 'Un article normal'],
  ['made', 'Fait avec d\'autres articles', 'Chacun a son stock et peut se vendre seul. Reliure, Taoki...'],
  ['pieces', 'Livres jamais vendus seuls', 'Chaque livre a son code-barres, un seul prix. Kid\'s Zone...'],
  ['set', 'Pack fermé', 'Il arrive dans son plastique, avec son code et sa quantité'],
];

// The kinds of pack a product can be (lib/compose.js).
export default function PackFields({ form, set, products, productId, getCost }) {
  const [other, setOther] = useState(null); // which article gets another choice
  const byId = new Map(products.map(p => [p.id, p]));
  const articles = products.filter(p => !isMade(p));
  const { madeOf, pieces } = form;
  const used = madeOf.flatMap(m => m.ids);
  const change = (i, data) => set('madeOf', madeOf.map((m, k) => (k === i ? { ...m, ...data } : m)));
  const removeId = (i, id) => { const ids = madeOf[i].ids.filter(x => x !== id); if (ids.length) change(i, { ids }); else set('madeOf', madeOf.filter((_, k) => k !== i)); };
  const pack = { madeOf };
  const cost = getCost ? madeCost(pack, byId, getCost) : 0;
  const apart = insideSum(pack, byId);
  const unpriced = madeOf.map(m => byId.get(m.ids[0])).find(p => p && !p.basePriceSell);
  const rows = pieces.length ? pieces : [{ name: '', code: '' }, { name: '', code: '' }];
  const piece = (i, data) => set('pieces', rows.map((x, k) => (k === i ? { ...x, ...data } : x)));

  return (
    <>
      <div role="radiogroup" aria-label="Est-ce un pack ?" className="flex flex-col gap-2">
        {KINDS.map(([v, title, text]) => (
          <button key={v} type="button" role="radio" aria-checked={form.packKind === v} onClick={() => { if (v === 'made' && form.packKind !== 'made' && !madeOf.length && !(toNumber(form.basePriceSell) > 0)) set('priceFollows', true); set('packKind', v); if (v === 'pieces' && !pieces.length) set('pieces', [{ name: "Student's book", code: '' }, { name: 'Activity book', code: '' }]); }} className={`press min-h-14 rounded-xl border-2 px-4 py-2 text-left ${form.packKind === v ? 'border-[#0D47A1] bg-[#EAF0FA]' : 'border-[#C9D5E8] bg-white'}`}>
            <span className="block text-[16px] font-extrabold">{title}</span><span className="block text-[14px] font-bold text-[#52617A]">{text}</span>
          </button>
        ))}
      </div>

      {form.packKind === 'made' && (
        <div className="flex flex-col gap-2.5">
          {madeOf.map((m, i) => (
            <div key={m.ids[0]} className="bg-[#F3F6FB] rounded-2xl p-3.5 flex flex-col gap-2">
              {m.ids.map((id, k) => (
                <div key={id} className="flex items-center gap-2 text-[16px] font-extrabold">
                  <span className="flex-1 min-w-0">{k > 0 && <span className="text-[#52617A]">ou </span>}<bdi>{byId.get(id)?.name || 'Produit supprimé'}</bdi></span>
                  <button type="button" onClick={() => removeId(i, id)} aria-label={`Enlever ${byId.get(id)?.name || 'ce produit'}`} className="press w-11 h-11 shrink-0 rounded-xl bg-white text-[#52617A] grid place-items-center"><X size={18} /></button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[15px] font-bold text-[#52617A]">Quantité<input inputMode="numeric" value={m.quantity || ''} onChange={e => change(i, { quantity: parseInt(e.target.value.replace(/\D/g, '').slice(0, 3)) || 0 })} onBlur={() => !m.quantity && change(i, { quantity: 1 })} aria-label={`Quantité de ${byId.get(m.ids[0])?.name}`} className="w-16 h-11 rounded-xl border border-[#C9D5E8] bg-white text-center text-[17px] font-black text-[#14213D]" /></label>
                {other !== i && <button type="button" onClick={() => setOther(i)} className="press min-h-11 text-[15px] font-extrabold text-[#0D47A1] underline">Ou un autre à la place</button>}
              </div>
              {other === i && <ProductPicker allProducts={articles} excludeId={productId} selectedIds={[]} hideIds={used} onAdd={id => { change(i, { ids: [...m.ids, id] }); setOther(null); }} placeholder="Autre taille, autre modèle..." />}
            </div>
          ))}
          <ProductPicker allProducts={articles} excludeId={productId} selectedIds={[]} hideIds={used} onAdd={id => set('madeOf', [...madeOf, { ids: [id], quantity: 1 }])} placeholder={madeOf.length ? 'Ajouter un article' : 'Chercher le premier article'} />
          {madeOf.length > 0 && (
            <p className="text-[16px] font-extrabold">
              De quoi en faire {madeStock(pack, byId)}.{apart > 0 && ` Vendus seuls : ${formatPrice(apart)}.`}{getCost && (cost > 0 ? ` Achat : ${formatPrice(cost)}.` : " Il manque un prix d'achat.")}
            </p>
          )}
          <Toggle checked={form.priceFollows} onChange={v => set('priceFollows', v)} label="Le prix du pack suit le prix de ses articles" />
          {form.priceFollows && unpriced && <p className="text-[15px] font-extrabold text-[#A33B00]"><bdi>{unpriced.name}</bdi> n'a pas de prix : le pack garde le sien.</p>}
        </div>
      )}

      {form.packKind === 'pieces' && (
        <div className="flex flex-col gap-2.5">
          {rows.map((x, i) => (
            <div key={i} className="bg-[#F3F6FB] rounded-2xl p-3.5 flex flex-col gap-2.5">
              <label className={labelCls}>Livre {i + 1}<span className="flex items-center gap-2"><input value={x.name} dir="auto" onChange={e => piece(i, { name: e.target.value })} className={inputCls} />{rows.length > 2 && <button type="button" onClick={() => set('pieces', rows.filter((_, k) => k !== i))} aria-label={`Enlever le livre ${i + 1}`} className="press w-[52px] h-[52px] shrink-0 rounded-xl bg-white text-[#52617A] grid place-items-center"><X size={20} /></button>}</span></label>
              <label className={labelCls}>Son code-barres<span className="flex items-center gap-2"><input value={x.code} onChange={e => piece(i, { code: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Scanner" autoComplete="off" className={inputCls} /><ScanButton onCode={code => piece(i, { code })} /></span></label>
            </div>
          ))}
          <button type="button" onClick={() => set('pieces', [...rows, { name: '', code: '' }])} className="press h-[52px] rounded-xl border border-[#C9D5E8] text-[16px] font-extrabold flex items-center justify-center gap-2"><Plus size={20} /> Un livre de plus</button>
          <p className="text-[15px] font-bold text-[#52617A]">Le stock compte les packs complets. À la caisse, on scanne chaque livre et le pack est compté une fois.</p>
        </div>
      )}

      {form.packKind === 'set' && (
        <ProductPicker allProducts={articles} excludeId={productId} selectedIds={form.setParts} onAdd={id => set('setParts', [...form.setParts, id])} onRemove={id => set('setParts', form.setParts.filter(x => x !== id))} placeholder="Les livres qu'il contient" />
      )}
    </>
  );
}
