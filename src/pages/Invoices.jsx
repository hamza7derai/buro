import { useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cancelInvoice, useInvoices } from '../hooks/useInvoices';
import { printInvoice } from '../components/invoices/printInvoice';
import { useToast } from '../components/Toast';
import { NotFoundDrawing } from '../components/Drawings';
import { formatPrice } from '../lib/pricing';

const flat = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dateOf = i => new Date(i.createdAt?.seconds ? i.createdAt.seconds * 1000 : Date.now());
const monthOf = i => dateOf(i).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

export default function Invoices() {
  const { isAdmin, user, userData } = useAuth();
  const { invoices, loading, failed } = useInvoices();
  const toast = useToast();
  const [q, setQ] = useState('');

  const words = flat(q).split(/\s+/).filter(Boolean);
  const shown = invoices.filter(i => words.every(w => flat(`${i.number} ${i.clientName} ${i.clientICE}`).includes(w)));
  const months = [...new Set(shown.map(monthOf))];

  async function cancel(invoice) {
    if (!window.confirm(`Annuler la facture ${invoice.number} ? Son numéro ne sera pas réutilisé.`)) return;
    try {
      await cancelInvoice(invoice, userData?.displayName || user?.email || '');
      toast('Facture annulée');
    } catch (err) {
      console.error(err);
      toast("La facture n'a pas été annulée. Vérifiez internet.", 'error');
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 pt-6 pb-5 md:px-8">
        <div className="max-w-[860px] mx-auto flex flex-col gap-4">
          <h1 className="text-[28px] font-black leading-none tracking-tight">Factures<span className="text-[#FFC107]">.</span></h1>
          <label className="flex items-center gap-2.5 bg-white rounded-xl px-3.5 h-14">
            <Search size={22} className="text-[#0D47A1] shrink-0" aria-hidden="true" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Numéro, client ou ICE" aria-label="Chercher une facture" className="flex-1 min-w-0 h-11 bg-transparent outline-none text-[18px] font-bold text-[#14213D] placeholder:text-[#52617A] placeholder:font-semibold" />
          </label>
        </div>
      </header>
      <main className="max-w-[860px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
        {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E] py-2">Les factures ne se chargent pas. Rechargez la page.</p>}
        {loading && <p className="py-10 text-center text-[16px] font-bold text-[#52617A]">Chargement des factures...</p>}
        {!loading && !failed && !shown.length && (
          <div className="py-12 flex flex-col items-center gap-3.5 text-center">
            <NotFoundDrawing />
            <div className="text-[19px] font-extrabold">{q ? 'Aucune facture trouvée' : 'Pas encore de facture'}</div>
            {!q && <p className="text-[16px] font-semibold text-[#52617A] max-w-[360px]">Créez-la après une vente à la caisse, ou depuis les bons d'un client.</p>}
          </div>
        )}
        {months.map(month => {
          const list = shown.filter(i => monthOf(i) === month);
          return (
            <section key={month} className="flex flex-col gap-2">
              <h2 className="flex justify-between items-baseline gap-3 pt-2 text-[17px] font-black"><span className="first-letter:uppercase">{month}</span><span className="tabular-nums">{formatPrice(list.filter(i => i.status !== 'cancelled').reduce((s, i) => s + i.total, 0))}</span></h2>
              {list.map(i => {
                const off = i.status === 'cancelled';
                return (
                  <article key={i.id} className="bg-white rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex-1 min-w-[190px]">
                      <div className="text-[17px] font-extrabold leading-tight"><bdi>{i.clientName}</bdi></div>
                      <div className="text-[14px] font-bold text-[#52617A]">{i.number} · {dateOf(i).toLocaleDateString('fr-FR')}{off && <span className="text-[#B3261E]"> · Annulée</span>}</div>
                    </div>
                    <div className={`text-[19px] font-black tabular-nums ${off ? 'line-through text-[#52617A]' : ''}`}>{formatPrice(i.toPay)}</div>
                    <div className="flex gap-1">
                      <button onClick={() => printInvoice(i)} aria-label={`Imprimer ${i.number}`} className="press w-11 h-11 rounded-xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><Printer size={20} /></button>
                      {isAdmin && !off && <button onClick={() => cancel(i)} className="press h-11 px-3 text-[15px] font-extrabold text-[#B3261E]">Annuler</button>}
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </main>
    </div>
  );
}
