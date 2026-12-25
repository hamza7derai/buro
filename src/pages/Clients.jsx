import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus } from 'lucide-react';
import { useClients } from '../hooks/useClients';
import { useOpenBons } from '../hooks/useAccounts';
import ClientForm from '../components/clients/ClientForm';
import { NotFoundDrawing } from '../components/Drawings';
import { saleTime, sumDue } from '../lib/accounts';
import { formatPrice } from '../lib/pricing';

const flat = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function age(seconds) {
  if (!Number.isFinite(seconds)) return "aujourd'hui";
  const days = Math.floor((Date.now() / 1000 - seconds) / 86400);
  if (days < 1) return "aujourd'hui";
  if (days < 60) return `depuis ${days} jour${days > 1 ? 's' : ''}`;
  return `depuis ${Math.floor(days / 30)} mois`;
}

export default function Clients() {
  const { clients, loading } = useClients();
  const { bons, loading: loadingBons, failed } = useOpenBons();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [onlyDue, setOnlyDue] = useState(true);
  const [adding, setAdding] = useState(false);

  const accounts = useMemo(() => {
    const byClient = Map.groupBy ? Map.groupBy(bons, b => b.clientId) : bons.reduce((m, b) => m.set(b.clientId, [...(m.get(b.clientId) || []), b]), new Map());
    return clients.map(c => {
      const open = byClient.get(c.id) || [];
      return { ...c, open: open.length, due: sumDue(open), oldest: Math.min(...open.map(saleTime)) };
    });
  }, [clients, bons]);

  const owed = accounts.filter(c => c.due > 0);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const shown = accounts
    .filter(c => (words.length ? words.every(w => flat(`${c.name} ${c.phone} ${c.ice}`).includes(w)) : !onlyDue || c.open > 0))
    .sort((a, b) => b.due - a.due || a.name.localeCompare(b.name, 'fr'));

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 pt-6 pb-5 md:px-8">
        <div className="max-w-[860px] mx-auto flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h1 className="text-[28px] font-black leading-none tracking-tight">Qui nous doit<span className="text-[#FFC107]"> ?</span></h1>
            <div className="sm:text-right"><span className="text-[34px] leading-none font-black tabular-nums">{failed ? '?' : formatPrice(owed.reduce((s, c) => s + c.due, 0))}</span><span className="block text-[15px] font-bold text-[#DCE8FA] mt-1">{owed.length} client{owed.length > 1 ? 's' : ''}</span></div>
          </div>
          <div className="flex gap-2.5">
            <label className="flex-1 min-w-0 flex items-center gap-2.5 bg-white rounded-xl px-3.5 h-14">
              <Search size={22} className="text-[#0D47A1] shrink-0" aria-hidden="true" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, téléphone ou ICE" aria-label="Chercher un client" className="flex-1 min-w-0 h-11 bg-transparent outline-none text-[18px] font-bold text-[#14213D] placeholder:text-[#52617A] placeholder:font-semibold" />
            </label>
            <button onClick={() => setAdding(true)} aria-label="Nouveau client" className="press h-14 px-4 rounded-xl bg-[#FFC107] text-[#14213D] font-extrabold text-[16px] flex items-center gap-2 shrink-0"><UserPlus size={22} /><span className="hidden sm:inline">Nouveau</span></button>
          </div>
        </div>
      </header>
      <main className="max-w-[860px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
        <div className="flex gap-2" role="group" aria-label="Filtrer">
          {[[true, 'À payer'], [false, 'Tous']].map(([v, l]) => <button key={l} aria-pressed={!q && onlyDue === v} onClick={() => { setOnlyDue(v); setQ(''); }} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold ${!q && onlyDue === v ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l}</button>)}
        </div>
        {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E] py-2">Les comptes ne se chargent pas. Rechargez la page.</p>}
        {(loading || loadingBons) && <p className="py-10 text-center text-[16px] font-bold text-[#52617A]">Chargement des clients...</p>}
        {!loading && !loadingBons && !shown.length && (
          <div className="py-12 flex flex-col items-center gap-3.5 text-center">
            <NotFoundDrawing />
            <div className="text-[19px] font-extrabold">{q ? 'Aucun client trouvé' : onlyDue ? 'Personne ne vous doit rien' : 'Pas encore de client'}</div>
          </div>
        )}
        {shown.map(c => (
          <button key={c.id} onClick={() => navigate(`/admin/clients/${c.id}`)} className="item-rise press bg-white rounded-2xl px-4 py-3.5 flex items-center gap-3.5 text-left">
            <span className="flex-1 min-w-0">
              <span className="block text-[17px] font-extrabold leading-tight">{c.name}</span>
              <span className="block text-[15px] font-bold text-[#52617A] mt-0.5">{[c.open > 0 && `${c.open} bon${c.open > 1 ? 's' : ''} ${age(c.oldest)}`, c.phone].filter(Boolean).join(' · ') || 'sans téléphone'}</span>
            </span>
            {c.due !== 0 && <span className={`text-right shrink-0 ${c.due > 0 ? 'text-[#A33B00]' : 'text-[#0D47A1]'}`}><span className="block text-[23px] leading-none font-black tabular-nums">{formatPrice(Math.abs(c.due))}</span>{c.due < 0 && <span className="block text-[14px] font-bold mt-1">en sa faveur</span>}</span>}
          </button>
        ))}
      </main>
      {adding && <ClientForm onClose={() => setAdding(false)} onSaved={id => navigate(`/admin/clients/${id}`)} />}
    </div>
  );
}
