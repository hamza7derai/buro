import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { removeService, saveServices, useServices } from '../hooks/useServices';
import { useProducts } from '../hooks/useProducts';
import { useToast } from '../components/Toast';
import Dot from '../components/Dot';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { formatPrice } from '../lib/pricing';
import { findService, sortTiers } from '../lib/services';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const text = n => (n || n === 0 ? String(n).replace('.', ',') : '');
const clean = v => v.replace(/[^\d.,]/g, '');

// The prices given by the owner; the quantities are a first guess, to correct here.
const FIRST = [
  { name: 'Photocopie noir', code: 'FC', cost: 0.15, tiers: [{ from: 1, price: 0.5 }, { from: 50, price: 0.3 }] },
  { name: 'Impression noir', code: 'IMP', cost: 0.15, tiers: [{ from: 1, price: 1 }, { from: 10, price: 0.5 }, { from: 100, price: 0.3 }] },
  { name: 'Couleur', code: 'COUL', cost: 0.45, tiers: [{ from: 1, price: 2 }, { from: 10, price: 1.5 }, { from: 50, price: 1 }] },
];

function Editor({ service, services, onClose }) {
  const { isAdmin } = useAuth();
  const { getCost, findCode } = useProducts();
  const toast = useToast();
  const [name, setName] = useState(service?.name || '');
  const [code, setCode] = useState(service?.code || '');
  const [cost, setCost] = useState(service && isAdmin ? text(getCost({ id: service.id }) || '') : '');
  const [active, setActive] = useState(service?.active !== false);
  const [rows, setRows] = useState(() => (service ? sortTiers(service.tiers) : [{ from: 1, price: '' }]).map(t => ({ from: text(t.from), price: text(t.price) })));
  const [busy, setBusy] = useState(false);
  const set = (n, key, v) => setRows(list => list.map((r, i) => (i === n ? { ...r, [key]: v } : r)));

  async function save(e) {
    e.preventDefault();
    const tiers = sortTiers(rows.map((r, i) => ({ from: i ? Math.round(num(r.from)) : 1, price: num(r.price) })));
    const short = code.trim();
    const same = short && services.find(s => s.id !== service?.id && s.code?.toLowerCase() === short.toLowerCase());
    if (!name.trim()) { toast('Écrivez le nom', 'error'); return; }
    if (!tiers.length || tiers.some(t => !(t.price > 0)) || tiers.length !== rows.length) { toast('Il manque un prix ou une quantité', 'error'); return; }
    if (new Set(tiers.map(t => t.from)).size !== tiers.length) { toast('Deux lignes ont la même quantité', 'error'); return; }
    if (/^\d+$/.test(short)) { toast('Le code doit avoir une lettre, comme FC', 'error'); return; }
    if (same || (short && findCode(short))) { toast(`Le code ${short} est déjà pris`, 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return; }
    setBusy(true);
    try {
      await saveServices([{ id: service?.id, data: { name: name.trim(), code: short, tiers, active, order: service?.order ?? services.length }, cost: isAdmin ? num(cost) : undefined }]);
      toast('Service enregistré');
      onClose();
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(`Supprimer « ${service.name} » ? Les anciennes ventes ne changent pas.`)) return;
    setBusy(true);
    try { await removeService(service.id); toast('Service supprimé'); onClose(); } catch (err) { console.error(err); toast("Il n'a pas été supprimé. Réessayez.", 'error'); setBusy(false); }
  }

  return (
    <Sheet title={service ? 'Modifier le service' : 'Nouveau service'} onClose={busy ? () => {} : onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-[1fr_110px] gap-2.5">
          <label className={labelCls}>Nom<input autoFocus={!service} value={name} onChange={e => setName(e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}>Code<input value={code} onChange={e => setCode(e.target.value.replace(/\s/g, '').toUpperCase())} placeholder="PL" className={fieldCls} /></label>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[15px] font-bold text-[#52617A] mb-1">Prix selon la quantité</legend>
          {rows.map((r, n) => (
            <div key={n} className="flex items-center gap-2.5">
              <label className="flex-1 flex items-center gap-2 text-[16px] font-bold whitespace-nowrap">À partir de<input inputMode="numeric" value={n ? r.from : '1'} disabled={!n} onChange={e => set(n, 'from', e.target.value.replace(/\D/g, ''))} className={`${fieldCls} text-center disabled:bg-[#F3F6FB]`} /></label>
              <label className="flex-1 flex items-center gap-2 text-[16px] font-bold"><input inputMode="decimal" value={r.price} onChange={e => set(n, 'price', clean(e.target.value))} aria-label={`Prix de la ligne ${n + 1}`} className={`${fieldCls} text-right`} />DH</label>
              <button type="button" disabled={!n} onClick={() => setRows(list => list.filter((_, i) => i !== n))} aria-label={`Enlever la ligne ${n + 1}`} className="press w-11 h-11 shrink-0 grid place-items-center text-[#52617A] disabled:invisible"><Trash2 size={20} /></button>
            </div>
          ))}
          {rows.length < 5 && <button type="button" onClick={() => setRows(list => [...list, { from: '', price: '' }])} className="press self-start min-h-11 text-[16px] font-extrabold text-[#0D47A1] flex items-center gap-1.5"><Plus size={19} /> Un autre prix</button>}
        </fieldset>
        {isAdmin && <label className={labelCls}>Ce que coûte une page ou une pièce (DH)<input inputMode="decimal" value={cost} onChange={e => setCost(clean(e.target.value))} placeholder="0,15" className={fieldCls} /></label>}
        <label className="min-h-12 flex items-center gap-3 text-[17px] font-extrabold"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} className="w-6 h-6 accent-[#0D47A1]" /> Montrer dans la caisse</label>
        <button disabled={busy} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-60">{busy ? 'Un instant...' : 'Enregistrer'}</button>
        {service && isAdmin && <button type="button" disabled={busy} onClick={remove} className="press min-h-11 text-[15px] font-extrabold text-[#B3261E]">Supprimer ce service</button>}
      </form>
    </Sheet>
  );
}

export default function Services() {
  const { isAdmin } = useAuth();
  const { getCost, findCode } = useProducts();
  const { services, loading, failed } = useServices();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // {} or a service
  const [busy, setBusy] = useState(false);

  async function start() {
    if (!navigator.onLine) { toast('Il faut internet', 'error'); return; }
    setBusy(true);
    try {
      await saveServices(FIRST.map(({ cost, ...s }, order) => ({ data: { ...s, code: findCode(s.code) || findService(services, s.code) ? '' : s.code, active: true, order }, cost: isAdmin ? cost : undefined })));
      toast('3 services ajoutés. Vérifiez les quantités.');
    } catch (err) { console.error(err); toast("Ce n'est pas enregistré. Réessayez.", 'error'); } finally { setBusy(false); }
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 py-6 md:px-8">
        <div className="max-w-[860px] mx-auto flex items-center gap-4">
          <h1 className="flex-1 text-[28px] font-black leading-none tracking-tight">Services<Dot /></h1>
          <button onClick={() => setEditing({})} className="press h-12 px-5 rounded-xl bg-[#FFC107] text-[#14213D] text-[17px] font-black flex items-center gap-2"><Plus size={21} /> Ajouter</button>
        </div>
      </header>
      <main className="max-w-[860px] md:max-w-[924px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        {failed && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Les services ne se chargent pas. Publiez les nouvelles règles, puis rechargez la page.</p>}
        {!loading && !failed && !services.length && (
          <section className="bg-white rounded-2xl px-5 py-7 flex flex-col gap-4 items-start">
            <p className="text-[18px] font-extrabold leading-snug">Photocopie, impression, couleur : commencez avec vos prix, puis corrigez.</p>
            <button disabled={busy} onClick={start} className="press min-h-14 px-6 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-60">{busy ? 'Un instant...' : 'Ajouter ces 3 services'}</button>
          </section>
        )}
        {services.map(s => {
          const cost = isAdmin ? getCost({ id: s.id }) : 0;
          return (
            <button key={s.id} onClick={() => setEditing(s)} className={`press bg-white rounded-2xl px-[18px] py-4 text-left flex flex-col gap-3 ${s.active === false ? 'opacity-60' : ''}`}>
              <span className="flex items-center gap-3"><span className="flex-1 text-[20px] font-black leading-tight">{s.name}</span>{s.active === false && <span className="text-[15px] font-extrabold text-[#52617A]">Caché</span>}{s.code && <span className="px-3 py-1 rounded-lg bg-[#EAF0FA] text-[#0D47A1] text-[16px] font-black">{s.code}</span>}</span>
              <span className="flex flex-wrap gap-2">{sortTiers(s.tiers).map(t => (
                <span key={t.from} className="flex-1 min-w-[104px] rounded-xl bg-[#F3F6FB] px-3.5 py-2.5">
                  <span className="block text-[14px] font-bold text-[#52617A]">{t.from === 1 ? 'Dès 1' : `Dès ${t.from}`}</span>
                  <span className="block text-[20px] font-black tabular-nums whitespace-nowrap">{formatPrice(t.price)}</span>
                  {cost > 0 && <span className={`block text-[14px] font-extrabold tabular-nums ${t.price > cost ? 'text-[#1B6B3A]' : 'text-[#B3261E]'}`}>{t.price > cost ? '+' : ''}{formatPrice(t.price - cost)}</span>}
                </span>
              ))}</span>
              {isAdmin && <span className="text-[15px] font-bold text-[#52617A]">{cost > 0 ? `Coûte ${formatPrice(cost)} la page ou la pièce` : 'Coût pas encore écrit'}</span>}
            </button>
          );
        })}
      </main>
      {editing && <Editor service={editing.id ? editing : null} services={services} onClose={() => setEditing(null)} />}
    </div>
  );
}
