import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import { useBags } from '../hooks/useBags';
import { useProducts } from '../hooks/useProducts';
import { usePurchaseOrders } from '../hooks/usePurchaseOrders';
import NewBag from '../components/bags/NewBag';
import { NotFoundDrawing } from '../components/Drawings';
import SearchField from '../components/SearchField';
import { useToast } from '../components/Toast';
import { bagCode, groupOf, missingOf, planBags, totalOf } from '../lib/bags';
import { flat, searchProducts } from '../lib/codes';
import { formatPrice } from '../lib/pricing';
import { currentSchoolYear, shortGrade } from '../lib/schoolLists';
import Loading from '../components/Loading';

const GROUPS = [
  ['now', 'En cours'],  ['todo', 'En pile'], ['wait', 'Attendent un livre'], ['short', 'Incomplets'], ['ready', 'Prêts'], ['taken', 'Pris, incomplets'], ['done', 'Terminés'],
];
const LABELS = { ...Object.fromEntries(GROUPS), now: 'Ticket pas encore tapé', todo: 'En pile', wait: 'Attend un livre', short: 'Incomplet', ready: 'Prêt', taken: 'Pris, incomplet', done: 'Terminé', cancelled: 'Annulé' };
const COLORS = { now: '#A33B00', todo: '#0D47A1', wait: '#A33B00', short: '#A33B00', ready: '#1B6B3A', taken: '#A33B00', done: '#52617A', cancelled: '#B3261E' };
const Empty = ({ children }) => <div className="py-12 px-6 flex flex-col items-center gap-3.5 text-center"><NotFoundDrawing /><div className="text-[18px] font-extrabold">{children}</div></div>;

function BagCard({ bag, group, lacks }) {
  const missing = bag.lines.filter(l => missingOf(l) > 0);
  const note = group === 'wait' ? `Attend : ${lacks.map(l => l.name).join(', ')}` : group === 'taken' || group === 'short' ? `Manque : ${missing.map(l => l.name).join(', ')}` : '';
  return (
    <Link to={`/admin/preparations/${bag.id}`} className="press bg-white rounded-2xl px-4 py-3 flex items-center gap-4">
      <span className="text-[30px] leading-none font-black tabular-nums w-[80px] shrink-0">{bagCode(bag.number)}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[17px] font-extrabold leading-tight"><bdi>{bag.name || bag.schoolName || 'Sans nom'}</bdi></span>
        <span className="block text-[14px] font-bold text-[#52617A]">{bag.name && <bdi>{bag.schoolName}</bdi>}{bag.grade ? ` ${shortGrade(bag.grade)}` : bag.free ? ' Sans liste' : ''}</span>
        <span className="block text-[14px] font-extrabold mt-0.5 line-clamp-2" style={{ color: COLORS[group] }}><bdi>{note || LABELS[group]}</bdi></span>
      </span>
      {group !== 'done' && group !== 'cancelled' && bag.lines.length > 0 && <span className="text-[16px] font-black tabular-nums text-[#52617A] shrink-0" aria-label={`${bag.lines.length - missing.length} articles sur ${bag.lines.length}`}>{bag.lines.length - missing.length}/{bag.lines.length}</span>}
    </Link>
  );
}

// Books that are here while a bag still waits for them: who gets them first.
function Arrived({ needs }) {
  const here = needs.filter(n => n.book && n.have > 0);
  if (!here.length) return <Empty>Aucun livre à mettre dans un sac</Empty>;
  return here.map(n => (
    <article key={n.key} className="bg-white rounded-2xl p-4">
      <h2 className="text-[17px] font-extrabold leading-tight"><bdi>{n.name}</bdi></h2>
      <p className="text-[14px] font-bold text-[#52617A] mt-0.5">{n.have} à mettre dans {n.bags.filter(b => b.ok).length > 1 ? 'ces sacs' : 'ce sac'}{n.bags.some(b => b.online) && ' (W : commande du site)'}{n.short > 0 && `, il en manquera ${n.short}`}</p>
      <div className="flex flex-wrap gap-2 mt-3">
        {n.bags.map(b => <Link key={b.id} to={b.online ? `/admin/commandes/${b.id}` : `/admin/preparations/${b.id}`} className={`press min-w-[76px] h-12 px-3 rounded-xl grid place-items-center text-[19px] font-black tabular-nums ${b.ok ? 'bg-[#0D47A1] text-white' : 'bg-[#F3F6FB] text-[#52617A]'}`}>{bagCode(b.number)}</Link>)}
      </div>
    </article>
  ));
}

function ToOrder({ needs, onOrder = new Map(), canOrder }) {
  const { isManager } = useAuth();
  const { updateProduct } = useProducts();
  const navigate = useNavigate();
  const toast = useToast();
  const [onlyBooks, setOnlyBooks] = useState(true);
  const rows = needs.map(n => ({ ...n, coming: onOrder.get(n.product?.id) || 0 })).filter(n => n.short > 0 && (!onlyBooks || n.book));
  const brands = [...new Set(rows.map(r => r.product?.brand || ''))].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
  const left = r => Math.max(0, r.short - r.coming);

  function order(list) {
    navigate('/admin/achats/nouveau', { state: { items: list.map(r => ({
      productId: r.product?.id || null, name: r.name, barcode: r.product?.barcode || '', currentStock: r.product?.totalStock ?? null, quantityOrdered: left(r), isNewProduct: !r.product,
    })) } });
  }

  return (
    <>
      <div className="flex gap-2" role="group" aria-label="Filtrer">
        {[[true, 'Livres'], [false, 'Tout']].map(([v, l]) => <button key={l} aria-pressed={onlyBooks === v} onClick={() => setOnlyBooks(v)} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold ${onlyBooks === v ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l}</button>)}
      </div>
      {!rows.length && <Empty>Rien à commander pour les sacs</Empty>}
      {brands.map(brand => {
        const list = rows.filter(r => (r.product?.brand || '') === brand).sort((a, b) => !!b.product?.hardToFind - !!a.product?.hardToFind || b.short - a.short);
        const todo = list.filter(r => left(r) > 0);
        return (
          <section key={brand} className="bg-white rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <h2 className="flex-1 min-w-0 text-[18px] font-black"><bdi>{brand || 'Sans éditeur'}</bdi></h2>
              {canOrder && todo.length > 0 && <button onClick={() => order(todo)} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[16px] font-extrabold">Commander</button>}
            </div>
            <ul className="mt-2">
              {list.map(r => (
                <li key={r.key} className="flex items-center gap-3 py-2.5 border-t border-[#E4EAF4]">
                  <div className="flex-1 min-w-0">
                    <div className="text-[16px] font-extrabold leading-tight"><bdi>{r.name}</bdi></div>
                    <div className="text-[14px] font-bold text-[#52617A]">{r.bags.length} client{r.bags.length > 1 ? 's' : ''}, le premier est {bagCode(r.bags.find(b => !b.ok)?.number ?? r.bags[0].number)}{r.coming > 0 && ` · ${r.coming} déjà commandé${r.coming > 1 ? 's' : ''}`}</div>
                    {isManager && r.product && r.book && (
                      <label className="min-h-11 flex items-center gap-2.5 text-[15px] font-bold cursor-pointer">
                        <input type="checkbox" checked={!!r.product.hardToFind} onChange={e => updateProduct(r.product.id, { hardToFind: e.target.checked }).catch(err => { console.error(err); toast("Pas enregistré. Vérifiez internet.", 'error'); })} className="w-5 h-5 accent-[#0D47A1]" /> Difficile à trouver
                      </label>
                    )}
                  </div>
                  <span className="text-[28px] font-black tabular-nums shrink-0" style={{ color: left(r) ? '#A33B00' : '#52617A' }}>{left(r)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

// Supplier orders are for the owner only, so they are read only for him.
function ToOrderWithSuppliers({ needs }) {
  const { orders } = usePurchaseOrders();
  const onOrder = useMemo(() => {
    const m = new Map();
    orders.filter(o => ['envoyée', 'partielle'].includes(o.status)).forEach(o => (o.items || []).forEach(i => {
      const n = (i.quantityOrdered || 0) - (i.quantityReceived || 0);
      if (i.productId && n > 0) m.set(i.productId, (m.get(i.productId) || 0) + n);
    }));
    return m;
  }, [orders]);
  return <ToOrder needs={needs} onOrder={onOrder} canOrder />;
}

export default function Bags() {
  const { isAdmin } = useAuth();
  const [season] = useState(currentSchoolYear);
  const { bags, loading, failed } = useBags(season);
  const { products, findCode, variantBarcodeIndex } = useProducts();
  const navigate = useNavigate();
  const toast = useToast();
  const asked = useLocation().state;
  const [tab, setTab] = useState(asked?.tab || 'bags');
  const [group, setGroup] = useState(asked?.group || null);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(!!asked?.new);
  // Asked once by the caisse: refreshing the page must not open it again.
  useEffect(() => { navigate('.', { replace: true, state: null }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { confirmed } = useOrderNotifications();
  const { waiting, needs } = useMemo(() => planBags(bags, products, confirmed, variantBarcodeIndex), [bags, products, confirmed, variantBarcodeIndex]);
  const groups = useMemo(() => bags.map(b => [b, groupOf(b, waiting)]), [bags, waiting]);
  const count = g => groups.filter(([, x]) => x === g).length;

  const shownGroup = group || (count('now') ? 'now' : 'todo');

  const text = flat(q).trim();
  const shown = useMemo(() => {
    if (!text) return groups.filter(([, g]) => g === shownGroup);
    const digits = text.replace(/\D/g, '');
    if (/^\d{1,4}$/.test(text)) return groups.filter(([b]) => b.number === Number(text));
    const people = groups.filter(([b]) => text.split(/\s+/).every(w => flat(`${b.name} ${b.schoolName} ${b.grade}`).includes(w)) || (digits.length >= 5 && (b.phone || '').replace(/\D/g, '').includes(digits)));
    if (people.length) return people;
    // A book: the bags that still wait for it
    const ids = new Set(searchProducts(text, products).map(p => p.id));
    return groups.filter(([b, g]) => g !== 'done' && g !== 'cancelled' && b.lines.some(l => missingOf(l) > 0 && (ids.has(l.productId) || l.parts?.some(id => ids.has(id)))));
  }, [text, groups, shownGroup, products]);

  function enter(code) {
    setTab('bags');
    const bag = /^\d{1,4}$/.test(code) && bags.find(b => b.number === Number(code));
    if (bag) { navigate(`/admin/preparations/${bag.id}`); return; }
    const hit = findCode(code);
    setQ(hit ? hit.product.name : code);
    if (hit && !bags.some(b => b.lines.some(l => missingOf(l) > 0 && (l.productId === hit.product.id || l.parts?.includes(hit.product.id))))) toast(`Aucun sac n'attend ${hit.product.name}`, 'info');
  }

  const TABS = [['bags', 'Tous'], ['arrived', 'Livres arrivés'], ['order', 'À commander']];
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-4 pt-5 md:px-8">
        <div className="max-w-[860px] mx-auto flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[28px] font-black leading-none tracking-tight">Sacs<span className="text-[#FFC107]">.</span></h1>
            <button onClick={() => setAdding(true)} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] font-black text-[17px] flex items-center gap-2"><Plus size={21} /> Sac</button>
          </div>
          <SearchField value={q} onChange={v => { setQ(v); setTab('bags'); }} onCode={enter} placeholder="Numéro, nom, téléphone ou livre" />
          <nav className="flex gap-1 -mb-px overflow-x-auto">
            {TABS.map(([v, l]) => <button key={v} aria-current={tab === v ? 'page' : undefined} onClick={() => { setTab(v); setQ(''); }} className={`press h-12 px-4 rounded-t-xl text-[16px] font-extrabold whitespace-nowrap ${tab === v ? 'bg-[#F3F6FB] text-[#14213D]' : 'text-white'}`}>{l}</button>)}
          </nav>
        </div>
      </header>
      <main className="max-w-[860px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
        {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">Les sacs ne se chargent pas. Rechargez la page.</p>}
        {loading && <p className="py-10 text-center text-[16px] font-bold text-[#52617A]"><Loading /></p>}
        {!loading && !failed && tab === 'bags' && (
          <>
            {!text && (
              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrer">
                {GROUPS.filter(([v]) => v !== 'now' || count(v) > 0).map(([v, l]) => <button key={v} aria-pressed={shownGroup === v} onClick={() => setGroup(v)} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold whitespace-nowrap ${shownGroup === v ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l} {count(v)}</button>)}
              </div>
            )}
            {!shown.length && <Empty>{text ? 'Aucun sac trouvé' : bags.length ? 'Aucun sac ici' : 'Pas encore de sac cette année'}</Empty>}
            {shown.slice(0, 150).map(([b, g]) => <BagCard key={b.id} bag={b} group={g} lacks={waiting.get(b.id) || []} />)}
            {shown.length > 150 && <p className="text-center text-[15px] font-bold text-[#52617A] py-2">Les 150 premiers sur {shown.length}. Cherchez par numéro ou par nom.</p>}
            {!text && shownGroup === 'taken' && shown.length > 0 && <p className="text-[15px] font-bold text-[#52617A] text-center">Reste à recevoir : {formatPrice(shown.reduce((s, [b]) => s + Math.max(0, totalOf(b) - b.paid), 0))}</p>}
          </>
        )}
        {!loading && !failed && tab === 'arrived' && <Arrived needs={needs} />}
        {!loading && !failed && tab === 'order' && (isAdmin ? <ToOrderWithSuppliers needs={needs} /> : <ToOrder needs={needs} />)}
      </main>
      {adding && <NewBag season={season} onClose={() => setAdding(false)} onOpen={id => navigate(`/admin/preparations/${id}`)} />}
    </div>
  );
}
