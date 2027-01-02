import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Sheet from './caisse/Sheet';
import InstallApp from './InstallApp';
import { useState, useEffect } from 'react';
import { LayoutDashboard, Package, ClipboardList, Truck, Users, BarChart3, Bell, X, DatabaseBackup, Search, ClipboardCheck, ScanBarcode, Ellipsis, FileText, School, Backpack, Receipt, Printer, Clock, BookHeart } from 'lucide-react';
import { db } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { keepAppOffline } from '../lib/offline';
import { formatPrice } from '../lib/pricing';
import { OrderNotificationsProvider, useOrderNotifications } from '../context/OrderNotificationsContext';

function getInitials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join('');
}

const NAV_ITEMS = [
  { to: '/admin/pos', icon: ScanBarcode, label: 'Caisse' },
  { to: '/admin/stock', icon: Search, label: 'Stock' },
  { to: '/admin/comptage', icon: ClipboardCheck, label: 'Comptage', access: 'manager' },
  { to: '/admin/produits', icon: Package, label: 'Produits', access: 'manager' },
  { to: '/admin/commandes', icon: ClipboardList, label: 'Commandes', access: 'manager' },
  { to: '/admin/ventes', icon: Receipt, label: 'Ventes' },
  { to: '/admin/preparations', icon: Backpack, label: 'Sacs' },
  { to: '/admin/achats', icon: Truck, label: 'Achats', access: 'admin' },
  { to: '/admin/clients', icon: Users, label: 'Clients', access: 'manager' },
  { to: '/admin/factures', icon: FileText, label: 'Factures', access: 'manager' },
  { to: '/admin/services', icon: Printer, label: 'Services', access: 'manager' },
  { to: '/admin/listes', icon: School, label: 'Listes' },
  { to: '/admin/histoires', icon: BookHeart, label: 'Histoires', access: 'manager' },
  { to: '/admin/horaires', icon: Clock, label: 'Horaires', access: 'admin' },
  { to: '/admin', icon: LayoutDashboard, label: 'Tableau de bord', end: true, access: 'admin' },
  { to: '/admin/analytics', icon: BarChart3, label: 'Analyses', access: 'admin' },
  { to: '/admin/sauvegarde', icon: DatabaseBackup, label: 'Sauvegarde', access: 'admin' },
];

const SEEN = 'younasser_commandes_vues';

function NewOrderBanner() {
  const navigate = useNavigate();
  const { banner, dismissBanner } = useOrderNotifications();

  if (!banner) return null;

  return (
    <div className="shrink-0 bg-[#FFC107] text-[#14213D] px-5 py-2 flex items-center justify-between gap-4 animate-[banner-slide-in_0.25s_ease-out]">
      <div className="flex items-center gap-2.5 min-w-0">
        <Bell size={16} className="shrink-0" />
        <span className="text-[16px] font-extrabold truncate">
          Nouvelle commande : <bdi>{banner.clientName}</bdi>, {formatPrice(banner.total)}
        </span>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={() => { navigate(`/admin/commandes/${banner.id}`); dismissBanner(); }}
          className="press h-11 px-5 rounded-xl bg-[#14213D] text-white text-[16px] font-extrabold"
        >
          Voir
        </button>
        <button onClick={dismissBanner} aria-label="Fermer" className="press w-11 h-11 grid place-items-center"><X size={20} /></button>
      </div>
    </div>
  );
}

function Badge({ count, fresh }) {
  if (!count) return null;
  return (
    <span className={`${fresh ? 'dot-pulse' : ''} absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFC107] text-[#14213D] text-[11px] font-black flex items-center justify-center`}>
      {count > 9 ? '9+' : count}
    </span>
  );
}

function OnlineDot() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return (
    <span className="flex items-center gap-2.5 text-[14px] font-bold text-[#DCE8FA]">
      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${online ? 'bg-[#FFC107]' : 'bg-[#FF8A80]'}`} />
      <span className="hidden lg:inline">{online ? 'En ligne' : 'Pas de connexion'}</span>
    </span>
  );
}

// Computer: blue menu on the left (icons only on a narrow window).
// Phone: five tabs at the bottom, the rest under "Plus".
function LayoutInner() {
  const { userData, logout, isAdmin, isManager } = useAuth();
  const navItems = NAV_ITEMS.filter(i => !i.access || (i.access === 'admin' ? isAdmin : isManager));
  const location = useLocation();
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [suspendedCount, setSuspendedCount] = useState(0);
  const { orders, pendingCount } = useOrderNotifications();
  const name = userData?.displayName || userData?.email || 'Compte';

  useEffect(() => { keepAppOffline(); }, []);

  useEffect(() => {
    const q = query(collection(db, 'drafts'), where('status', '==', 'suspended'));
    return onSnapshot(q, snap => setSuspendedCount(snap.size), err => console.error(err));
  }, []);

  // The badge pulses for the orders to call that this device has not shown yet.
  const [seen, setSeen] = useState(() => { try { return JSON.parse(localStorage.getItem(SEEN)) || []; } catch { return []; } });
  const toCall = orders.filter(o => o.step === 'call').map(o => o.id).join();
  const onOrders = location.pathname.startsWith('/admin/commandes');
  if (onOrders && toCall && seen.join() !== toCall) setSeen(toCall.split(','));
  useEffect(() => { try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* private window */ } }, [seen]);
  const fresh = !!toCall && toCall.split(',').some(id => !seen.includes(id));

  const badge = item => item.label === 'Commandes' ? pendingCount : item.label === 'Ventes' ? suspendedCount : 0;
  // The caisse is a computer screen: on a phone it moves under "Plus".
  const phoneItems = isManager ? [navItems[1], navItems[4], navItems[2], navItems[3], navItems[0], ...navItems.slice(5)] : navItems;
  const tabs = phoneItems.slice(0, 4);
  const rest = phoneItems.slice(4);
  const inRest = rest.some(i => i.end ? location.pathname === i.to : location.pathname.startsWith(i.to));

  return (
    <div className="admin h-dvh flex flex-col md:flex-row overflow-hidden">
      <aside className="hidden md:flex w-[72px] lg:w-[208px] shrink-0 bg-[#0D47A1] flex-col px-3 lg:px-3.5 py-5 overflow-y-auto">
        <div className="text-white text-[25px] font-black tracking-tight px-3 pb-5 text-center lg:text-left">
          <span className="hidden lg:inline">younasser</span><span className="lg:hidden">y</span><span className="text-[#FFC107]">.</span>
        </div>
        <nav aria-label="Menu" className="flex flex-col gap-1">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              className={({ isActive }) => `press h-[46px] shrink-0 rounded-[10px] flex items-center justify-center lg:justify-start gap-3 px-3 text-[15px] ${isActive ? 'bg-white text-[#0D47A1] font-extrabold' : 'text-[#DCE8FA] font-bold hover:bg-white/10'}`}
            >
              <span className="relative shrink-0"><item.icon size={21} aria-hidden="true" /><Badge count={badge(item)} fresh={fresh && item.label === 'Commandes'} /></span>
              <span className="hidden lg:inline whitespace-nowrap">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-5 flex flex-col gap-3 items-center lg:items-stretch lg:px-3">
          <InstallApp className="press min-h-11 shrink-0 rounded-[10px] bg-[#FFC107] text-[#14213D] text-[15px] font-extrabold flex items-center justify-center gap-2 px-2.5"><span className="hidden lg:inline">Installer l'app</span></InstallApp>
          <OnlineDot />
          <div className="flex items-center gap-2.5" title={name}>
            <span className="w-9 h-9 shrink-0 rounded-full bg-[#FFC107] text-[#14213D] font-black text-[13px] flex items-center justify-center">{getInitials(name)}</span>
            <span className="hidden lg:block min-w-0">
              <span className="block text-white text-[14px] font-bold truncate">{name}</span>
              <button onClick={() => setLeaving(true)} className="text-[13px] font-bold text-[#DCE8FA] underline">Déconnexion</button>
            </span>
          </div>
          <button onClick={() => setLeaving(true)} className="lg:hidden text-[12px] font-bold text-[#DCE8FA] underline">Sortir</button>
        </div>
      </aside>

      <main className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
        <NewOrderBanner />
        <div className="flex-1 min-h-0 overflow-hidden">
          <Outlet />
        </div>
      </main>

      {more && (
        <div className="md:hidden fixed inset-0 z-40 bg-[#14213D]/50 flex items-end" onClick={() => setMore(false)}>
          <nav aria-label="Autres pages" className="sheet-up w-full bg-white rounded-t-3xl p-4 pb-24 grid grid-cols-2 gap-2.5" onClick={e => e.stopPropagation()}>
            {rest.map(item => (
              <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMore(false)} className={({ isActive }) => `press h-[60px] rounded-2xl px-4 flex items-center gap-3 text-[16px] font-extrabold ${isActive ? 'bg-[#0D47A1] text-white' : 'bg-[#F3F6FB] text-[#14213D]'}`}>
                <span className="relative shrink-0"><item.icon size={22} aria-hidden="true" /><Badge count={badge(item)} fresh={fresh && item.label === 'Commandes'} /></span>{item.label}
              </NavLink>
            ))}
            <InstallApp className="press h-[60px] rounded-2xl px-4 flex items-center gap-3 text-left text-[16px] font-extrabold bg-[#FFF1C2] text-[#14213D]">Installer l'app</InstallApp>
            <button onClick={() => setLeaving(true)} className="press h-[60px] rounded-2xl px-4 text-left text-[16px] font-extrabold text-[#B3261E] bg-[#F3F6FB]">Déconnexion</button>
          </nav>
        </div>
      )}

      {leaving && (
        <Sheet title="Se déconnecter ?" onClose={() => setLeaving(false)}>
          <p className="text-[17px] font-bold leading-snug text-[#52617A]">{navigator.onLine ? 'Il faudra taper l\'email et le mot de passe pour revenir.' : 'Pas d\'internet : vous ne pourrez pas revenir avant qu\'il soit là.'}</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button autoFocus onClick={() => setLeaving(false)} className="press min-h-14 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] text-[17px] font-extrabold">Rester</button>
            <button onClick={logout} className="press min-h-14 rounded-2xl bg-[#B3261E] text-white text-[17px] font-extrabold">Se déconnecter</button>
          </div>
        </Sheet>
      )}

      <nav aria-label="Menu principal" className="md:hidden relative z-50 shrink-0 bg-white border-t border-[#E4EAF4] flex pb-[env(safe-area-inset-bottom)]">
        {tabs.map(item => (
          <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMore(false)} className={({ isActive }) => `press flex-1 h-16 flex flex-col items-center justify-center gap-1 text-[12px] font-extrabold ${isActive && !more ? 'text-[#0D47A1]' : 'text-[#52617A]'}`}>
            <span className="relative"><item.icon size={24} aria-hidden="true" /><Badge count={badge(item)} fresh={fresh && item.label === 'Commandes'} /></span>{item.label}
          </NavLink>
        ))}
        {rest.length > 0 && (
          <button onClick={() => setMore(m => !m)} aria-expanded={more} className={`press flex-1 h-16 flex flex-col items-center justify-center gap-1 text-[12px] font-extrabold ${more || inRest ? 'text-[#0D47A1]' : 'text-[#52617A]'}`}>
            <span className="relative"><Ellipsis size={24} aria-hidden="true" /><Badge count={rest.reduce((n, i) => n + badge(i), 0)} fresh={fresh && rest.some(i => i.label === 'Commandes')} /></span>Plus
          </button>
        )}
      </nav>
    </div>
  );
}

export default function Layout() {
  return (
    <OrderNotificationsProvider>
      <LayoutInner />
    </OrderNotificationsProvider>
  );
}
