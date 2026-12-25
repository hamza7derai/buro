import { useState } from 'react';
import { useProducts } from '../hooks/useProducts';
import { useToast } from './Toast';
import ScanButton from './ScanButton';
import { searchProducts } from '../lib/codes';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const field = 'h-12 rounded-xl border border-[#C9D5E8] bg-white px-3 text-[17px] font-extrabold text-[#14213D] w-full min-w-0';
const labelCls = 'text-[14px] font-bold text-[#52617A] flex flex-col gap-1 min-w-0';

// A line typed by hand has no product yet: the stock can't go anywhere until
// it is matched to one, or created.
function MatchLine({ line, set }) {
  const { findCode, products } = useProducts();
  const [text, setText] = useState('');

  function applyCode(code) {
    const hit = findCode(code);
    if (hit) set({ productId: hit.product.id, matched: hit.product.name, isNew: false });
    else set({ isNew: true, barcode: code });
    setText('');
  }

  if (line.matched) {
    return (
      <p className="text-[15px] font-bold text-[#0D47A1]">
        Relié à {line.matched} <button type="button" onClick={() => set({ productId: null, matched: '' })} className="underline text-[#52617A] h-11 px-2">Changer</button>
      </p>
    );
  }
  if (line.isNew) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[15px] font-bold">Nouveau produit, caché du site jusqu'à ce que vous le complétiez.</p>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={labelCls}>Code-barres<input value={line.barcode} onChange={e => set({ barcode: e.target.value })} className={field} /></label>
          <label className={labelCls}>Prix de vente (DH)<input inputMode="decimal" value={line.price} onChange={e => set({ price: e.target.value })} className={field} /></label>
        </div>
        <button type="button" onClick={() => set({ isNew: false })} className="self-start h-11 underline text-[15px] font-bold text-[#52617A]">Il existe déjà</button>
      </div>
    );
  }
  const found = text.trim().length > 1 ? searchProducts(text, products).slice(0, 5) : [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && text.trim()) { e.preventDefault(); applyCode(text.trim()); } }}
          placeholder="Scanner le livre, ou chercher son nom"
          aria-label={`Relier ${line.name} à un produit`}
          className={field}
        />
        <ScanButton onCode={applyCode} />
      </div>
      {found.map(p => (
        <button type="button" key={p.id} onClick={() => set({ productId: p.id, matched: p.name })} className="press text-left bg-white rounded-xl px-3 py-2.5 text-[15px] font-bold">{p.name}</button>
      ))}
      <button type="button" onClick={() => set({ isNew: true })} className="self-start h-11 text-[15px] font-extrabold text-[#0D47A1]">Créer un nouveau produit</button>
    </div>
  );
}

export default function ReceiveOrder({ order, onReceive, onDone, onClose }) {
  const { products, findCode, getCost } = useProducts();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState(() => order.items.map((it, index) => {
    // The product may have been deleted, or created since the order was sent.
    const hit = products.find(p => p.id === it.productId) || (it.barcode && findCode(it.barcode)?.product) || null;
    const left = Math.max(0, (it.quantityOrdered || 0) - (it.quantityReceived || 0));
    return {
      index, name: it.name, ordered: it.quantityOrdered || 0, already: it.quantityReceived || 0, left,
      qty: String(left), cost: '', knownCost: hit ? getCost(hit) : 0,
      productId: hit?.id || null, wasLinked: !!hit, matched: !it.productId && hit ? hit.name : '',
      isNew: false, barcode: it.barcode || '', price: '',
    };
  }));
  const set = (index, patch) => setLines(ls => ls.map(l => l.index === index ? { ...l, ...patch } : l));

  async function confirm() {
    const arrived = lines.filter(l => (parseInt(l.qty) || 0) > 0);
    if (!arrived.length) { toast('Aucune quantité reçue', 'error'); return; }
    for (const l of arrived) {
      if (l.isNew) {
        if (!(num(l.price) > 0)) { toast(`Prix de vente manquant : ${l.name}`, 'error'); return; }
        if (l.barcode.trim() && findCode(l.barcode)) { toast(`Le code de ${l.name} existe déjà`, 'error'); return; }
      } else if (!l.productId) { toast(`À relier à un produit : ${l.name}`, 'error'); return; }
    }
    setSaving(true);
    try {
      const { complete, items } = await onReceive(order, arrived.map(l => ({
        index: l.index,
        qty: parseInt(l.qty),
        cost: num(l.cost),
        ...(l.isNew
          ? { newProduct: { name: l.name, barcode: l.barcode.trim(), price: num(l.price) } }
          : { productId: l.productId }),
      })));
      toast(complete ? 'Commande reçue, stock à jour' : 'Stock à jour, le reste est encore attendu');
      onDone(items);
    } catch (err) {
      console.error(err);
      toast("Rien n'a été enregistré. Vérifiez la connexion et réessayez.", 'error');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-[#14213D]/50 flex items-end md:items-center justify-center" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label="Réceptionner la commande" onClick={e => e.stopPropagation()} className="sheet-up bg-white text-[#14213D] w-full md:max-w-[640px] max-h-[92dvh] rounded-t-3xl md:rounded-3xl flex flex-col">
        <div className="p-5 pb-3">
          <h2 className="text-[22px] font-black">Qu'est-ce qui est arrivé ?</h2>
          <p className="text-[15px] font-semibold text-[#52617A]">Mettez 0 pour ce qui manque : la commande restera ouverte.</p>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 flex flex-col gap-3">
          {lines.map(l => (
            <article key={l.index} className="bg-[#F3F6FB] rounded-2xl p-4 flex flex-col gap-3">
              <div>
                <h3 dir="auto" className="text-[17px] font-extrabold leading-tight">{l.name}</h3>
                <p className="text-[14px] font-bold text-[#52617A] mt-0.5">Commandé {l.ordered}{l.already > 0 && ` · déjà reçu ${l.already}`}</p>
              </div>
              {l.left === 0 ? <p className="text-[15px] font-extrabold text-[#0D47A1]">Complet</p> : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className={labelCls}>Reçu maintenant<input inputMode="numeric" value={l.qty} onChange={e => set(l.index, { qty: e.target.value.replace(/\D/g, '') })} className={field} /></label>
                    <label className={labelCls}>Prix d'achat (DH)<input inputMode="decimal" value={l.cost} placeholder={l.knownCost ? String(l.knownCost).replace('.', ',') : ''} onChange={e => set(l.index, { cost: e.target.value })} className={field} /></label>
                  </div>
                  {(!l.wasLinked || l.matched) && (parseInt(l.qty) || 0) > 0 && <MatchLine line={l} set={p => set(l.index, { wasLinked: false, ...p })} />}
                </>
              )}
            </article>
          ))}
        </div>
        <div className="p-5 grid grid-cols-[1fr_2fr] gap-2.5">
          <button onClick={onClose} className="press h-14 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">Annuler</button>
          <button onClick={confirm} disabled={saving} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-50">{saving ? 'Un instant...' : 'Ajouter au stock'}</button>
        </div>
      </section>
    </div>
  );
}
