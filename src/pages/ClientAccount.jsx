import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { ArrowLeft, ChevronDown, Pencil, Phone, Printer } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useClients } from '../hooks/useClients';
import { cancelPayment, useClientAccount } from '../hooks/useAccounts';
import { useToast } from '../components/Toast';
import AccountTicket from '../components/clients/AccountTicket';
import ClientForm from '../components/clients/ClientForm';
import PaySheet from '../components/clients/PaySheet';
import InvoiceSheet from '../components/invoices/InvoiceSheet';
import Sheet from '../components/caisse/Sheet';
import { DoneDrawing } from '../components/Drawings';
import { groupItems, isOpen, sumDue } from '../lib/accounts';
import { printNodes } from '../lib/printTickets';
import { formatPrice } from '../lib/pricing';
import { KIND_LABELS } from '../lib/stockMoves';
import Loading from '../components/Loading';

const when = s => s?.seconds ? new Date(s.seconds * 1000).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : "à l'instant";
const loadItems = async id => (await getDocs(collection(db, 'sales', id, 'saleItems'))).docs.map(d => d.data());
const FILTERS = [['open', 'Non payés'], ['paid', 'Payés'], ['all', 'Tous']];

function state(sale) {
  if (sale.status === 'refunded') return ['Remboursé', '#52617A'];
  if (!sale.dueAmount) return ['Payé', '#1B6B3A'];
  if (sale.dueAmount < 0) return ['En sa faveur', '#0D47A1'];
  return sale.paymentStatus === 'partial' ? ['Payé en partie', '#A33B00'] : ['Non payé', '#A33B00'];
}

function Items({ lines }) {
  return (
    <ul className="flex flex-col">
      {lines.map((i, n) => (
        <li key={n} className="flex gap-3 justify-between py-1.5 text-[15px] font-bold">
          <span className="min-w-0"><bdi>{i.name}{i.variantLabel && ` ${i.variantLabel}`}</bdi>{KIND_LABELS[i.kind] && <span className="text-[#A33B00]"> {KIND_LABELS[i.kind]}</span>} <span className="text-[#52617A]">× {i.kind ? Math.abs(i.quantity) : i.qty}</span></span>
          <span className="tabular-nums shrink-0">{formatPrice(i.totalPrice)}</span>
        </li>
      ))}
    </ul>
  );
}

function Bon({ sale, checked, onCheck }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [label, color] = state(sale);

  async function toggle() {
    setOpen(o => !o);
    if (items) return;
    try { setItems(await loadItems(sale.id)); } catch (err) { console.error(err); setOpen(false); toast('Les articles ne se chargent pas', 'error'); }
  }

  return (
    <article className={`rounded-2xl bg-white ${checked ? 'ring-2 ring-[#0D47A1]' : ''}`}>
      <div className="flex items-stretch">
        {onCheck && (
          <label className="grid place-items-center w-14 shrink-0 cursor-pointer">
            <input type="checkbox" checked={checked} onChange={onCheck} aria-label={`Choisir le bon ${sale.saleNumber}`} className="w-6 h-6 accent-[#0D47A1]" />
          </label>
        )}
        <button onClick={toggle} aria-expanded={open} className={`flex-1 min-w-0 py-3.5 pr-3 flex items-center gap-3 text-left ${onCheck ? '' : 'pl-4'}`}>
          <span className="flex-1 min-w-0">
            <span className="block text-[17px] font-extrabold">{when(sale.createdAt)}</span>
            <span className="block text-[14px] font-bold text-[#52617A]"><span className="whitespace-nowrap">{sale.saleNumber}</span>{' '}<span className="whitespace-nowrap">· {sale.itemsCount} art.</span></span>
            {sale.invoiceNumber && <span className="block text-[14px] font-bold text-[#0D47A1]">Facture {sale.invoiceNumber}</span>}
          </span>
          <span className="text-right shrink-0">
            <span className="block text-[19px] font-black tabular-nums leading-tight">{formatPrice(isOpen(sale) ? sale.dueAmount : sale.total)}</span>
            <span className="block text-[14px] font-bold" style={{ color }}>{label}</span>
            {isOpen(sale) && sale.dueAmount !== sale.total && <span className="block text-[14px] font-bold text-[#52617A]">sur {formatPrice(sale.total)}</span>}
          </span>
          <ChevronDown size={20} className={`shrink-0 text-[#52617A] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="px-4 pb-3 border-t border-[#E4EAF4] pt-2">
          {items ? <Items lines={items} /> : <p className="py-2 text-[15px] font-bold text-[#52617A]"><Loading /></p>}
          {sale.discountAmount > 0 && <p className="flex justify-between text-[15px] font-bold py-1.5"><span>Remise du bon</span><span>-{formatPrice(sale.discountAmount)}</span></p>}
          {sale.discountGiven > 0 && <p className="flex justify-between text-[15px] font-bold py-1.5"><span>Remise du compte</span><span>-{formatPrice(sale.discountGiven)}</span></p>}
        </div>
      )}
    </article>
  );
}

export default function ClientAccount() {
  const { id } = useParams();
  const { isAdmin, user, userData } = useAuth();
  const { clients, loading: loadingClients } = useClients();
  const { sales, payments, loading, failed } = useClientAccount(id);
  const toast = useToast();
  const [filter, setFilter] = useState('open');
  const [picked, setPicked] = useState(new Set());
  const [sheet, setSheet] = useState(null); // 'edit' | 'pay' | { items } | { paid } | { invoice }
  const [busy, setBusy] = useState(false);

  const client = clients.find(c => c.id === id);
  const open = sales.filter(isOpen);
  // Unpaid bons can be settled, and any bon without a facture can get one.
  const canPick = s => isOpen(s) || (!s.invoiceNumber && s.status !== 'refunded');
  const chosen = sales.filter(s => picked.has(s.id) && canPick(s));
  const toSettle = chosen.filter(isOpen);
  const shown = filter === 'open' ? open : filter === 'paid' ? sales.filter(s => !isOpen(s)) : sales;
  const due = sumDue(open);
  const oldestFirst = [...chosen].reverse();
  const pickable = shown.filter(canPick);
  const allPicked = pickable.length > 0 && pickable.every(s => picked.has(s.id));

  const toggle = saleId => setPicked(p => { const n = new Set(p); if (!n.delete(saleId)) n.add(saleId); return n; });

  async function showItems() {
    setBusy(true);
    try {
      setSheet({ items: groupItems((await Promise.all(chosen.map(s => loadItems(s.id)))).flat()) });
    } catch (err) {
      console.error(err);
      toast('Les articles ne se chargent pas', 'error');
    } finally { setBusy(false); }
  }

  function printPayment(payment) {
    printNodes([<AccountTicket key="p" title="PAIEMENT" client={client} bons={payment.bons} due={payment.due} payment={payment} />]);
  }

  async function undo(payment) {
    if (!window.confirm(`Annuler ce paiement de ${formatPrice(payment.amount)} ? Les bons redeviennent non payés.`)) return;
    try {
      await cancelPayment(payment, userData?.displayName || user?.email || '');
      toast('Paiement annulé');
    } catch (err) {
      console.error(err);
      toast(err.message === 'refunded' ? "Un de ces bons a été remboursé, l'annulation n'est plus possible" : "Le paiement n'a pas été annulé", 'error');
    }
  }

  if (!client) {
    return (
      <div className="h-full grid place-items-center bg-[#F3F6FB] text-[#14213D] p-6 text-center">
        <div><p className="text-[19px] font-extrabold">{loadingClients ? <Loading /> : "Ce client n'existe plus"}</p>{!loadingClients && <Link to="/admin/clients" className="inline-block mt-3 text-[17px] font-extrabold text-[#0D47A1] underline">Tous les clients</Link>}</div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#F3F6FB] text-[#14213D]">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <header className="bg-[#0D47A1] text-white px-4 pt-4 pb-5 md:px-8">
          <div className="max-w-[860px] mx-auto">
            <div className="flex items-center gap-1 -ml-2">
              <Link to="/admin/clients" aria-label="Tous les clients" className="press w-11 h-11 grid place-items-center rounded-xl text-white"><ArrowLeft size={24} /></Link>
              <h1 className="flex-1 min-w-0 text-[24px] font-black leading-tight">{client.name}</h1>
              {client.phone && <a href={`tel:${client.phone}`} aria-label={`Appeler ${client.name}`} className="press w-11 h-11 grid place-items-center rounded-xl bg-white/15 text-white"><Phone size={21} /></a>}
              <button onClick={() => setSheet('edit')} aria-label="Modifier le client" className="press w-11 h-11 grid place-items-center rounded-xl bg-white/15 ml-1.5"><Pencil size={20} /></button>
            </div>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <div><div className="text-[16px] font-bold text-[#DCE8FA]">{due < 0 ? 'En sa faveur' : 'Reste à payer'}</div><div className="text-[44px] leading-none font-black tabular-nums tracking-tight mt-1">{loading || failed ? '...' : formatPrice(Math.abs(due))}</div></div>
              <div className="text-[15px] font-bold text-[#DCE8FA]">{[client.phone, client.ice && `ICE ${client.ice}`, client.discountPercent > 0 && `Remise ${String(client.discountPercent).replace('.', ',')} %`].filter(Boolean).join(' · ')}</div>
            </div>
            {client.notes && <p className="mt-2 text-[15px] font-semibold text-[#DCE8FA] whitespace-pre-line">{client.notes}</p>}
          </div>
        </header>
        <main className="max-w-[860px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map(([v, l]) => <button key={v} aria-pressed={filter === v} onClick={() => { setFilter(v); setPicked(new Set()); }} className={`press h-11 px-4 rounded-full text-[15px] font-extrabold ${filter === v ? 'bg-[#14213D] text-white' : 'bg-white'}`}>{l}</button>)}
            {pickable.length > 0 && <button onClick={() => setPicked(allPicked ? new Set() : new Set(pickable.map(s => s.id)))} className="press h-11 px-3 ml-auto text-[15px] font-extrabold text-[#0D47A1]">{allPicked ? 'Aucun' : 'Tout choisir'}</button>}
          </div>
          {failed && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E] py-2">Le compte ne se charge pas. Rechargez la page.</p>}
          {loading && <p className="py-8 text-center text-[16px] font-bold text-[#52617A]">Chargement des bons...</p>}
          {!loading && !failed && !shown.length && <p className="py-8 text-center text-[17px] font-extrabold text-[#52617A]">{filter === 'open' ? 'Tout est payé.' : 'Aucun bon ici.'}</p>}
          {shown.map(s => <Bon key={s.id} sale={s} checked={picked.has(s.id) && canPick(s)} onCheck={canPick(s) ? () => toggle(s.id) : null} />)}

          {payments.length > 0 && (
            <section className="mt-4">
              <h2 className="text-[19px] font-black mb-2">Paiements</h2>
              <div className="flex flex-col gap-2">
                {payments.map(p => (
                  <article key={p.id} className="bg-white rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex-1 min-w-[180px]">
                      <div className={`text-[17px] font-extrabold ${p.status === 'cancelled' ? 'line-through text-[#52617A]' : ''}`}>{p.amount < 0 ? 'Rendu ' : ''}{formatPrice(Math.abs(p.amount))}</div>
                      <div className="text-[14px] font-bold text-[#52617A]">{[when(p.createdAt), `${p.bons.length} bon${p.bons.length > 1 ? 's' : ''}`, p.discount > 0 && `remise ${formatPrice(p.discount)}`, p.by, p.status === 'cancelled' && 'annulé'].filter(Boolean).join(' · ')}</div>
                    </div>
                    {p.status !== 'cancelled' && (
                      <div className="flex gap-1">
                        <button onClick={() => printPayment(p)} aria-label="Imprimer le paiement" className="press w-11 h-11 rounded-xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><Printer size={20} /></button>
                        {isAdmin && <button onClick={() => undo(p)} className="press h-11 px-3 text-[15px] font-extrabold text-[#B3261E]">Annuler</button>}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      {chosen.length > 0 && (
        <div className="shrink-0 bg-white border-t border-[#E4EAF4] px-4 py-3 md:px-8">
          <div className="max-w-[860px] mx-auto flex flex-wrap items-center gap-2">
            <div className="basis-full sm:basis-auto sm:flex-1 min-w-0 flex sm:block items-baseline justify-between"><div className="text-[14px] font-bold text-[#52617A]">{chosen.length} bon{chosen.length > 1 ? 's' : ''}{toSettle.length ? '' : ', payés'}</div><div className="text-[20px] md:text-[24px] leading-tight font-black tabular-nums whitespace-nowrap">{formatPrice(toSettle.length ? sumDue(chosen) : chosen.reduce((s, b) => s + b.total - (b.discountGiven || 0), 0))}</div></div>
            {chosen.every(s => !s.invoiceNumber) && <button onClick={() => setSheet({ invoice: chosen })} className="press flex-1 sm:flex-none h-14 px-3 md:px-5 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold">Facture</button>}
            <button disabled={busy} onClick={showItems} className="press flex-1 sm:flex-none h-14 px-3 md:px-5 rounded-2xl border border-[#C9D5E8] text-[16px] font-extrabold disabled:opacity-50">Détail</button>
            {isAdmin && toSettle.length > 0 && <button onClick={() => setSheet('pay')} className="press flex-1 sm:flex-none h-14 px-3 md:px-6 rounded-2xl bg-[#FFC107] text-[17px] font-black">{sumDue(chosen) < 0 ? 'Rendre' : 'Encaisser'}</button>}
          </div>
        </div>
      )}

      {sheet === 'edit' && <ClientForm client={client} onClose={() => setSheet(null)} onSaved={() => setSheet(null)} />}
      {sheet === 'pay' && <PaySheet client={client} bons={toSettle} onClose={() => setSheet(null)} onDone={paid => { setPicked(new Set()); setSheet({ paid }); }} />}
      {sheet?.invoice && (
        <InvoiceSheet sales={sheet.invoice} onClose={() => setSheet(null)} onKeep={kept => { setPicked(new Set(kept.map(s => s.id))); setSheet({ invoice: kept }); }} onDone={() => setPicked(new Set())} />
      )}
      {sheet?.items && (
        <Sheet title="Total par article" onClose={() => setSheet(null)} wide>
          <Items lines={sheet.items} />
          <div className="flex justify-between items-baseline border-t border-[#E4EAF4] pt-3 text-[18px] font-extrabold"><span>Reste à payer</span><span className="text-[26px] font-black tabular-nums">{formatPrice(sumDue(chosen))}</span></div>
          <button onClick={() => printNodes([<AccountTicket key="r" title="RELEVÉ" client={client} bons={oldestFirst} items={sheet.items} due={sumDue(chosen)} />])} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black flex items-center justify-center gap-2.5"><Printer size={21} /> Imprimer le relevé</button>
        </Sheet>
      )}
      {sheet?.paid && (
        <Sheet title="Paiement enregistré" onClose={() => setSheet(null)}>
          <div className="flex flex-col items-center gap-3 text-center py-2">
            <DoneDrawing />
            <div className="text-[34px] font-black tabular-nums leading-none mt-1">{formatPrice(Math.abs(sheet.paid.amount))}</div>
            <div className="text-[17px] font-bold text-[#52617A]">{sheet.paid.left > 0 ? `Il reste ${formatPrice(sheet.paid.left)} sur ces bons` : 'Ces bons sont soldés'}</div>
          </div>
          <button autoFocus onClick={() => printPayment(sheet.paid)} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black flex items-center justify-center gap-2.5"><Printer size={21} /> Imprimer</button>
        </Sheet>
      )}
    </div>
  );
}
