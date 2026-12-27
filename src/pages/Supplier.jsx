import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Phone } from 'lucide-react';
import { money } from '../components/purchases/ArrivalRow';
import SupplierSheet from '../components/purchases/SupplierSheet';
import ProductSheet from '../components/products/ProductSheet';
import SearchField from '../components/SearchField';
import { newArrivalId, useArrivals } from '../hooks/useArrivals';
import { useProducts } from '../hooks/useProducts';
import { useSuppliers } from '../hooks/useSuppliers';
import { searchProducts } from '../lib/codes';
import { betterThan, guessOwns, ownerOf } from '../lib/purchases';
import { isCounted } from '../lib/stock';
import { ArrivalLine } from './Purchases';
import Loading from '../components/Loading';

export default function Supplier() {
  const { id } = useParams();
  const { suppliers, loading } = useSuppliers();
  const { arrivals } = useArrivals();
  const { products, costs } = useProducts();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState('');
  const [opened, setOpened] = useState(null);
  const [count, setCount] = useState(40);
  const supplier = suppliers.find(x => x.id === id);

  const rows = useMemo(() => (supplier ? products.map(p => ({ p, offer: costs[p.id]?.offers?.[id], own: ownerOf(p, suppliers)?.id === id })).filter(r => r.offer || r.own) : []), [supplier, products, costs, suppliers, id]);
  if (!supplier) return <div className="h-full grid place-items-center bg-[#F3F6FB] text-[17px] font-bold text-[#52617A]">{loading ? <Loading /> : 'Fournisseur introuvable'}</div>;

  const mine = arrivals.filter(a => a.supplierId === id);
  const hits = new Set(searchProducts(q, rows.map(r => r.p)).map(p => p.id));
  const shown = rows.filter(r => hits.has(r.p.id)).sort((a, b) => b.own - a.own || a.p.name.localeCompare(b.p.name));
  const hints = guessOwns(supplier, rows.filter(r => r.offer).map(r => r.p));

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-4 md:px-8 pt-4 pb-5">
        <div className="max-w-[936px] mx-auto">
          <div className="flex items-center gap-1.5 -ml-2">
            <Link to="/admin/achats" aria-label="Retour aux achats" className="press w-11 h-11 grid place-items-center"><ArrowLeft size={24} /></Link>
            <h1 className="flex-1 min-w-0 text-[24px] font-black leading-tight"><bdi>{supplier.name}</bdi></h1>
            {supplier.phone && <a href={`tel:${supplier.phone}`} aria-label={`Appeler ${supplier.name}`} className="press w-11 h-11 grid place-items-center rounded-xl bg-white/15"><Phone size={21} /></a>}
            <button onClick={() => setEditing(true)} aria-label="Modifier le fournisseur" className="press w-11 h-11 grid place-items-center rounded-xl bg-white/15"><Pencil size={20} /></button>
          </div>
          <div className="mt-1 text-[16px] font-bold text-[#DCE8FA]"><bdi>{[supplier.phone, supplier.discount > 0 && `remise habituelle ${String(supplier.discount).replace('.', ',')}%`].filter(Boolean).join(' · ')}</bdi></div>
          <div className="text-[16px] font-extrabold"><bdi>{supplier.owns?.length ? `Ses livres : ${supplier.owns.join(', ')}` : ''}</bdi></div>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button onClick={() => navigate(`/admin/achats/arrivage/${newArrivalId()}`, { state: { isNew: true, supplierId: id } })} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] text-[16px] font-black">Nouvel arrivage</button>
            <button onClick={() => navigate('/admin/achats/nouveau', { state: { supplierId: id } })} className="press h-12 px-5 rounded-xl bg-white/15 text-[16px] font-extrabold">Commander</button>
          </div>
        </div>
      </header>
      <main className="max-w-[1000px] mx-auto px-3.5 md:px-8 py-5 flex flex-col gap-7">
        {!supplier.owns?.length && <button onClick={() => setEditing(true)} className="press bg-[#FFF1C2] rounded-2xl px-4 py-3.5 text-left text-[16px] font-bold"><b className="font-black">Dites quels livres sont à lui.</b> {hints.length ? <>Dans ses bons : <bdi>{hints.slice(0, 3).join(', ')}</bdi>.</> : 'Par exemple la série Esprit pour Esprit du Livre.'} Vous verrez où commander au meilleur prix.</button>}
        <section>
          <h2 className="text-[21px] font-black mb-2.5">Ses articles <span className="text-[#52617A]">{rows.length || ''}</span></h2>
          {rows.length > 8 && <div className="mb-2.5"><SearchField value={q} onChange={setQ} onCode={setQ} /></div>}
          {rows.length > 0 ? (
            <div className="bg-white rounded-2xl divide-y divide-[#E4EAF4] overflow-hidden">
              {shown.slice(0, count).map(({ p, offer, own }) => {
                const better = offer && betterThan(p, costs[p.id], suppliers, id, offer.cost);
                return (
                  <button key={p.id} onClick={() => setOpened(p)} className="press w-full min-h-[64px] px-4 md:px-5 py-2.5 flex items-center gap-3 text-left">
                    <span className="flex-1 min-w-0">
                      <span className="block text-[17px] font-extrabold leading-tight"><bdi>{p.name}</bdi></span>
                      <span className="block text-[15px] font-bold text-[#52617A]">{[own && 'À lui', offer?.code && `son code ${offer.code}`, `stock ${isCounted(p) ? p.totalStock ?? 0 : '?'}`].filter(Boolean).join(' · ')}</span>
                      {better && <span className="block text-[15px] font-extrabold text-[#A33B00]">{better.cost > 0 ? <>Moins cher chez <bdi>{better.supplier.name}</bdi> : {money(better.cost)}</> : <>C'est un article de <bdi>{better.supplier.name}</bdi></>}</span>}
                    </span>
                    {offer && <span className="text-right shrink-0"><span className="block text-[18px] font-black tabular-nums">{money(offer.cost)}</span><span className="block text-[14px] font-bold text-[#52617A] tabular-nums">{offer.discount > 0 && `${money(offer.listPrice)} −${String(offer.discount).replace('.', ',')}%`}</span></span>}
                  </button>
                );
              })}
              {!shown.length && <p className="p-5 text-[16px] font-bold text-[#52617A]">Rien avec ce nom</p>}
            </div>
          ) : <p className="text-[16px] font-bold text-[#52617A]">Ses articles et ses prix se rempliront avec le premier arrivage.</p>}
          {shown.length > count && <button onClick={() => setCount(c => c + 60)} className="press mt-2 min-h-11 px-2 text-[16px] font-extrabold text-[#0D47A1]">Voir plus</button>}
        </section>
        {mine.length > 0 && <section><h2 className="text-[21px] font-black mb-2.5">Ses bons</h2><div className="bg-white rounded-2xl divide-y divide-[#E4EAF4] overflow-hidden">{mine.map(a => <ArrivalLine key={a.id} arrival={a} withSupplier={false} />)}</div></section>}
        {(supplier.address || supplier.email || supplier.notes) && <p className="text-[16px] font-bold whitespace-pre-line">{[supplier.address, supplier.email, supplier.notes].filter(Boolean).join('\n')}</p>}
      </main>
      {editing && <SupplierSheet supplier={supplier} hints={hints} onClose={() => setEditing(false)} />}
      {opened && <ProductSheet key={opened.id} product={products.find(p => p.id === opened.id) || opened} onClose={() => setOpened(null)} onOpen={setOpened} />}
    </div>
  );
}
