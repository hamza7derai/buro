// What a school list of a cart or an order holds: every article, the ones the
// parent chose himself (`asked` = what the list had) and what he left out.
export default function ListLines({ item, open = false }) {
  const lines = [...(item.components || []).map(c => ({ ...c, name: c.name || 'Article' })), ...(item.typedLines || [])];
  const swapped = lines.filter(l => l.asked).length;
  return (
    <details open={open} className="mt-1 text-[#14213D]">
      <summary className="min-h-11 flex flex-wrap items-center gap-x-2 text-[16px] font-extrabold text-[#0D47A1] underline underline-offset-4 cursor-pointer">Voir les {lines.length} articles{swapped > 0 && <span className="inline-block px-2 py-0.5 rounded-lg bg-[#FFF0C2] text-[14px] text-[#14213D]">{swapped} changé{swapped > 1 ? 's' : ''}</span>}</summary>
      <ul className="text-[16px] font-semibold">
        {lines.map((l, i) => (
          <li key={i} className={`py-2 border-t border-[#E3EAF4] flex gap-2 ${l.asked ? 'bg-[#FFF8E3] px-2' : ''}`}>
            <b className="font-black tabular-nums shrink-0">{l.quantity * (item.quantity || item.qty || 1)} ×</b>
            <span className="flex-1 min-w-0"><bdi>{l.name}</bdi>{l.asked && <span className="block text-[14px] font-bold text-[#52617A]">À la place de : <bdi>{l.asked}</bdi></span>}</span>
          </li>
        ))}
      </ul>
      {item.leftOut?.length > 0 && <p className="py-2 border-t border-[#E3EAF4] text-[15px] font-bold text-[#52617A]">Déjà à la maison : <bdi>{item.leftOut.join(', ')}</bdi></p>}
    </details>
  );
}
