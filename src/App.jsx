import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { POSCartProvider } from './context/POSCartContext';
import { chooseApp } from './lib/install';
import LoadingSpinner from './components/LoadingSpinner';

// Admin/POS layout + pages
const Layout = lazy(() => import('./components/Layout'));
const Services = lazy(() => import('./pages/Services'));
const Hours = lazy(() => import('./pages/Hours'));
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const POS = lazy(() => import('./pages/POS'));
const Products = lazy(() => import('./pages/Products'));
const ProductForm = lazy(() => import('./pages/ProductForm'));
const Clients = lazy(() => import('./pages/Clients'));
const ClientAccount = lazy(() => import('./pages/ClientAccount'));
const Bags = lazy(() => import('./pages/Bags'));
const Bag = lazy(() => import('./pages/Bag'));
const SchoolLists = lazy(() => import('./pages/SchoolLists'));
const SchoolList = lazy(() => import('./pages/SchoolList'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Orders = lazy(() => import('./pages/Orders'));
const PrepareOrder = lazy(() => import('./pages/PrepareOrder'));
const Deliveries = lazy(() => import('./pages/Deliveries'));
const Sales = lazy(() => import('./pages/Sales'));
const Purchases = lazy(() => import('./pages/Purchases'));
const Arrival = lazy(() => import('./pages/Arrival'));
const ArrivalCount = lazy(() => import('./pages/ArrivalCount'));
const Supplier = lazy(() => import('./pages/Supplier'));
const PurchaseOrderForm = lazy(() => import('./pages/PurchaseOrderForm'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Stock = lazy(() => import('./pages/Stock'));
const Count = lazy(() => import('./pages/Count'));
const Categories = lazy(() => import('./pages/Categories'));
const Series = lazy(() => import('./pages/Series'));
const Stories = lazy(() => import('./pages/Stories'));
const StorySeries = lazy(() => import('./pages/StorySeries'));
const Backup = lazy(() => import('./pages/Backup'));

// Storefront layout + pages
const StoreLayout = lazy(() => import('./components/StoreLayout'));
const StoreHome = lazy(() => import('./pages/store/Home'));
const StoreCategories = lazy(() => import('./pages/store/Categories'));
const StoreCategoryDetail = lazy(() => import('./pages/store/CategoryDetail'));
const StoreProductDetail = lazy(() => import('./pages/store/ProductDetail'));
const StoreProductList = lazy(() => import('./pages/store/ProductList'));
const StoreManuels = lazy(() => import('./pages/store/Manuels'));
const StoreExamens = lazy(() => import('./pages/store/Examens'));
const StoreCoran = lazy(() => import('./pages/store/Coran'));
const StoreRomans = lazy(() => import('./pages/store/Romans'));
const StoreStories = lazy(() => import('./pages/store/Stories'));
const StoreStorySeries = lazy(() => import('./pages/store/StorySeries'));
const StoreRomanAsk = lazy(() => import('./pages/store/RomanAsk'));
const StoreRecentlyViewed = lazy(() => import('./pages/store/RecentlyViewed'));
const StorePacks = lazy(() => import('./pages/store/Packs'));
const StoreOrder = lazy(() => import('./pages/store/Order'));
const StorePackDetail = lazy(() => import('./pages/store/PackDetail'));
const StorePanier = lazy(() => import('./pages/store/Panier'));
const StoreCheckout = lazy(() => import('./pages/store/Checkout'));
const StoreProfil = lazy(() => import('./pages/store/Profil'));
const StoreNotFound = lazy(() => import('./pages/store/NotFound'));

function PrivateRoute({ children }) {
  const { user, loading, isStaff } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (!user) return <Navigate to="/admin/login" />;
  return isStaff ? children : <NoAccess />;
}

function NoAccess() {
  const { userData, logout } = useAuth();
  return (
    <div className="h-screen bg-[#f5f6fa] flex items-center justify-center p-5">
      <div className="bg-white border border-gray-200 rounded-2xl p-6 max-w-sm text-center flex flex-col gap-3">
        <h1 className="text-lg font-bold text-[#1a1a2e]">
          {userData?.loadError ? 'Connexion impossible' : 'Compte non activé'}
        </h1>
        <p className="text-[13px] text-gray-500">
          {userData?.loadError
            ? 'Vérifiez votre connexion internet, puis rechargez la page.'
            : `Le compte ${userData?.email || ''} n'a pas encore de rôle. Demandez à un administrateur de l'activer.`}
        </p>
        <button onClick={logout} className="text-[13px] font-semibold text-[#2563eb] hover:underline">Se déconnecter</button>
      </div>
    </div>
  );
}

// Pages a role can't use send it back to the sales screen.
function Only({ admin = false, children }) {
  const { isAdmin, isManager } = useAuth();
  return (admin ? isAdmin : isManager) ? children : <Navigate to="/admin/pos" replace />;
}

// GitHub Pages SPA support: public/404.html redirects unknown paths to
// /?redirect=<original-path>, so on mount we replay that path via the router
// (clean URL, no extra network round-trip) and drop the query param.
function RedirectHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect) {
      navigate(redirect, { replace: true });
    }
  }, [navigate]);

  return null;
}

export default function App() {
  const { pathname, search } = useLocation();
  useEffect(() => { if (!search.startsWith('?redirect=')) chooseApp(pathname); }, [pathname, search]);
  return (
    <>
      <RedirectHandler />
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route path="/admin/login" element={<Login />} />
          <Route path="/admin" element={
            <PrivateRoute>
              <POSCartProvider>
                <Layout />
              </POSCartProvider>
            </PrivateRoute>
          }>
            <Route index element={<Only admin><Dashboard /></Only>} />
            <Route path="pos" element={<POS />} />
            <Route path="stock" element={<Stock />} />
            <Route path="comptage" element={<Only><Count /></Only>} />
            <Route path="produits" element={<Only><Products /></Only>} />
            <Route path="produits/nouveau" element={<Only><ProductForm /></Only>} />
            <Route path="produits/:id" element={<Only><ProductForm /></Only>} />
            <Route path="categories" element={<Only admin><Categories /></Only>} />
            <Route path="series" element={<Only><Series /></Only>} />
            <Route path="histoires" element={<Only><Stories /></Only>} />
            <Route path="histoires/:id" element={<Only><StorySeries /></Only>} />
            <Route path="packs/*" element={<Navigate to="/admin/listes" replace />} />
            <Route path="clients" element={<Only><Clients /></Only>} />
            <Route path="clients/:id" element={<Only><ClientAccount /></Only>} />
            <Route path="preparations" element={<Bags />} />
            <Route path="preparations/:id" element={<Bag />} />
            <Route path="horaires" element={<Only admin><Hours /></Only>} />
            <Route path="services" element={<Only><Services /></Only>} />
            <Route path="listes" element={<SchoolLists />} />
            <Route path="listes/:id" element={<SchoolList />} />
            <Route path="factures" element={<Only><Invoices /></Only>} />
            <Route path="commandes/livraisons" element={<Only><Deliveries /></Only>} />
            <Route path="commandes/:id?" element={<Only><Orders /></Only>} />
            <Route path="commandes/:id/preparer" element={<Only><PrepareOrder /></Only>} />
            <Route path="ventes" element={<Sales />} />
            <Route path="achats" element={<Only admin><Purchases /></Only>} />
            <Route path="achats/nouveau" element={<Only admin><PurchaseOrderForm /></Only>} />
            <Route path="achats/arrivage/:id" element={<Only admin><Arrival /></Only>} />
            <Route path="achats/arrivage/:id/pointage" element={<Only admin><ArrivalCount /></Only>} />
            <Route path="achats/fournisseurs/:id" element={<Only admin><Supplier /></Only>} />
            <Route path="achats/:id" element={<Only admin><PurchaseOrderForm /></Only>} />
            <Route path="analytics" element={<Only admin><Analytics /></Only>} />
            <Route path="sauvegarde" element={<Only admin><Backup /></Only>} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
          <Route path="/" element={<StoreLayout />}>
            <Route index element={<StoreHome />} />
            <Route path="categories" element={<StoreCategories />} />
            <Route path="categories/:slug" element={<StoreCategoryDetail />} />
            <Route path="produit/:slug" element={<StoreProductDetail />} />
            <Route path="recherche" element={<StoreProductList />} />
            <Route path="promotions" element={<StoreProductList promotions />} />
            <Route path="manuels" element={<StoreManuels />} />
            <Route path="examens" element={<StoreExamens />} />
            <Route path="coran" element={<StoreCoran />} />
            <Route path="histoires" element={<StoreStories />} />
            <Route path="histoires/:id" element={<StoreStorySeries />} />
            <Route path="romans" element={<StoreRomans />} />
            <Route path="romans/demande" element={<StoreRomanAsk />} />
            <Route path="recemment-consultes" element={<StoreRecentlyViewed />} />
            <Route path="packs" element={<StorePacks />} />
            <Route path="packs/ecole/:schoolId" element={<StorePacks />} />
            <Route path="packs/:slug" element={<StorePackDetail />} />
            <Route path="panier" element={<StorePanier />} />
            <Route path="checkout" element={<StoreCheckout />} />
            <Route path="commande/:id" element={<StoreOrder />} />
            <Route path="profil" element={<StoreProfil />} />
            <Route path="*" element={<StoreNotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
