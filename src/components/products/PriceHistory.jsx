import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { formatPrice } from '../../lib/pricing';

export default function PriceHistory({ productId }) {
  const [rows, setRows] = useState(null);
  useEffect(() => onSnapshot(query(collection(db, 'priceChanges'), where('productId', '==', productId)),
    s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || Infinity) - (a.createdAt?.seconds || Infinity))),
    err => { console.error(err); setRows([]); }), [productId]);
  if (!rows?.length) return null;
  return (
    <section>
      <h3 className="text-[17px] font-black mb-1">Prix changés</h3>
      <ul>
        {rows.slice(0, 20).map(r => (
          <li key={r.id} className="flex items-baseline justify-between gap-3 py-2 border-t border-[#E4EAF4] first:border-t-0">
            <span className="text-[15px] font-bold text-[#52617A]">{[r.createdAt?.seconds && new Date(r.createdAt.seconds * 1000).toLocaleDateString('fr-FR'), r.by, r.variantLabel].filter(Boolean).join(' · ')}</span>
            <span className="text-[16px] font-black tabular-nums whitespace-nowrap"><span className="text-[#52617A] font-bold">{formatPrice(r.before)}</span> → {formatPrice(r.after)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
