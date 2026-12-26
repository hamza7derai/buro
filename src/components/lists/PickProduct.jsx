import { useMemo, useState } from 'react';
import Sheet from '../caisse/Sheet';
import { fieldCls } from '../caisse/styles';
import Thumb from '../Thumb';
import { formatPrice, getPrice } from '../../lib/pricing';
import { findProducts, suggest } from '../../lib/schoolLists';

// Chooses the product of one line of a list. Opens on the best guesses.
export default function PickProduct({ line, products, onPick, onText, onClose }) {
  const [q, setQ] = useState('');
  const found = useMemo(() => (q.trim() ? findProducts(q, products) : suggest(line?.listText || '', products)), [q, line, products]);
  return (
    <Sheet title={line?.listText || 'Ajouter un article'} onClose={onClose} wide>
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, marque ou code" aria-label="Chercher un produit" className={fieldCls} />
      <div className="flex flex-col gap-2 h-[50vh] overflow-y-auto">
        {found.map(p => (
          <button key={p.id} onClick={() => onPick(p)} className="press shrink-0 rounded-xl bg-[#F3F6FB] px-3 py-2 flex items-center gap-3 text-left">
            <Thumb src={p.mainImage} className="w-11 h-11" />
            <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-tight"><bdi>{p.name}</bdi>{p.brand && <span className="block text-[14px] font-bold text-[#52617A]"><bdi>{p.brand}</bdi></span>}</span>
            <span className="text-[16px] font-black tabular-nums shrink-0">{formatPrice(getPrice(p).price)}</span>
          </button>
        ))}
        {!found.length && <p className="py-4 text-[16px] font-bold text-[#52617A]">{q ? 'Aucun produit trouvé.' : 'Rien de ressemblant. Cherchez par nom, ou créez le produit dans Produits.'}</p>}
      </div>
      {onText && q.trim().length > 2 && <button onClick={() => onText(q.trim())} className="press min-h-14 px-4 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">Écrire « <bdi>{q.trim()}</bdi> » sans produit</button>}
    </Sheet>
  );
}
