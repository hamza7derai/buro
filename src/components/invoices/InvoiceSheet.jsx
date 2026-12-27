import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Printer } from 'lucide-react';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClients } from '../../hooks/useClients';
import { createInvoice, lastInvoiceSeq } from '../../hooks/useInvoices';
import { useProducts } from '../../hooks/useProducts';
import { CASH_LIMIT, buildInvoice, fitUnderLimit, invoiceNumber, saleDiscount } from '../../lib/invoices';
import { saleTime } from '../../lib/accounts';
import { formatPrice } from '../../lib/pricing';
import { useToast } from '../Toast';
import ClientPicker from '../caisse/ClientPicker';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';
import { DoneDrawing } from '../Drawings';
import { printInvoice } from './printInvoice';
import Loading from '../Loading';

const loadItems = async id => (await getDocs(collection(db, 'sales', id, 'saleItems'))).docs.map(d => d.data());

function Row({ label, value, big }) {
  return <div className={`flex justify-between items-baseline gap-3 ${big ? 'text-[18px] font-extrabold' : 'text-[16px] font-bold text-[#52617A]'}`}><span>{label}</span><span className={`tabular-nums whitespace-nowrap ${big ? 'text-[28px] font-black' : ''}`}>{formatPrice(value)}</span></div>;
}

// `sales`: the bons to put on one facture. onKeep: takes a shorter list of them.
export default function InvoiceSheet({ sales, onClose, onKeep, onDone }) {
  const { user, userData } = useAuth();
  const { clients, loading: loadingClients } = useClients();
  const { products } = useProducts();
  const toast = useToast();
  const [items, setItems] = useState(null); // { saleId: lines }
  const [lastSeq, setLastSeq] = useState(undefined);
  const [startText, setStartText] = useState('');
  const [picked, setPicked] = useState(null);
  const [typed, setTyped] = useState({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  const [year] = useState(() => new Date().getFullYear());
  const ids = sales.map(s => s.id).join();

  useEffect(() => {
    let on = true;
    Promise.all([Promise.all(ids.split(',').map(async id => [id, await loadItems(id)])), lastInvoiceSeq(year)])
      .then(([lists, seq]) => { if (on) { setItems(Object.fromEntries(lists)); setLastSeq(seq); } })
      .catch(err => { console.error(err); if (on) { toast('La facture ne se charge pas. Vérifiez internet.', 'error'); onClose(); } });
    return () => { on = false; };
  }, [ids, year]); // eslint-disable-line react-hooks/exhaustive-deps

  const clientId = picked?.id || sales[0].clientId;
  const known = clients.find(c => c.id === clientId) || picked;

  if (done) {
    return (
      <Sheet title="Facture créée" onClose={onClose}>
        <div className="flex flex-col items-center gap-3 text-center py-2">
          <DoneDrawing />
          <div className="text-[30px] font-black tabular-nums leading-none mt-1">{done.number}</div>
          <div className="text-[17px] font-bold text-[#52617A]">À payer : {formatPrice(done.toPay)}, timbre compris</div>
        </div>
        <button autoFocus onClick={() => printInvoice(done)} className="press h-14 rounded-2xl bg-[#FFC107] text-[18px] font-black flex items-center justify-center gap-2.5"><Printer size={21} /> Imprimer</button>
      </Sheet>
    );
  }
  if (!clientId) return <ClientPicker onPick={setPicked} onClose={onClose} />;
  if (!items || lastSeq === undefined || loadingClients || ids.split(',').some(id => !items[id])) {
    return <Sheet title="Facture" onClose={onClose}><p className="py-6 text-[16px] font-bold text-[#52617A]"><Loading /></p></Sheet>;
  }

  const form = {
    name: typed.name ?? (known?.invoiceName || known?.name || sales[0].clientName || ''),
    ice: typed.ice ?? (known?.ice || ''),
    address: typed.address ?? (known?.address || ''),
  };
  const set = key => e => setTyped(t => ({ ...t, [key]: e.target.value }));
  const all = sales.flatMap(s => items[s.id]);
  const discount = sales.reduce((s, b) => s + saleDiscount(b), 0);
  const invoice = buildInvoice(all, discount, id => products.find(p => p.id === id)?.tvaRate);
  const ice = form.ice.replace(/\s/g, '');
  const start = startText === '' ? 0 : parseInt(startText, 10);
  const next = invoiceNumber((lastSeq ?? start) + 1, year);
  const over = invoice.toPay > CASH_LIMIT;
  const oldestFirst = [...sales].sort((a, b) => saleTime(a) - saleTime(b));
  const fits = over && onKeep ? fitUnderLimit(oldestFirst, s => buildInvoice(items[s.id], saleDiscount(s)).total) : [];
  const problem = invoice.total <= 0 ? "Il n'y a rien à facturer sur ces bons"
    : !form.name.trim() ? 'Écrivez le nom du client'
      : ice && !/^\d{15}$/.test(ice) ? `Un ICE a 15 chiffres, celui-ci en a ${ice.replace(/\D/g, '').length}`
        : lastSeq === null && startText === '' ? "Écrivez le dernier numéro de l'ancien système" : '';

  const client = { id: known?.id || null, name: form.name.trim(), ice, address: form.address.trim() };

  async function create() {
    if (problem || saving) return;
    if (!navigator.onLine) { toast('Il faut internet pour créer une facture', 'error'); return; }
    if (over && !window.confirm(`Cette facture dépasse ${CASH_LIMIT} DH en espèces. La créer quand même ?`)) return;
    setSaving(true);
    try {
      const made = await createInvoice({ invoice, client, sales, year, startAfter: start, by: userData?.displayName || user?.email || '' });
      setDone(made);
      onDone?.(made);
      printInvoice(made);
    } catch (err) {
      console.error(err);
      const why = { changed: 'Un bon a changé ou a déjà une facture. Vérifiez et recommencez.', number: 'Ce numéro existe déjà. Rechargez la page.' }[err.message];
      toast(why || "La facture n'a pas été créée. Réessayez.", 'error');
      setSaving(false);
    }
  }

  return (
    <Sheet title={lastSeq === null ? 'Nouvelle facture' : `Facture ${next}`} onClose={onClose}>
      {lastSeq === null && (
        <label className={`${labelCls} bg-[#FFF6DA] rounded-2xl p-4`}>
          Dernier numéro de {year} fait avec l'ancien système (0 si aucun)
          <input autoFocus inputMode="numeric" value={startText} onChange={e => setStartText(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="Par exemple 22" className={fieldCls} />
          {startText !== '' && <span className="text-[16px] font-extrabold text-[#14213D]">Celle-ci sera {next}. C'est demandé une seule fois.</span>}
        </label>
      )}
      <label className={labelCls}>Nom sur la facture<input value={form.name} onChange={set('name')} className={fieldCls} /></label>
      <label className={labelCls}>ICE<input inputMode="numeric" value={form.ice} onChange={set('ice')} placeholder="15 chiffres" className={fieldCls} /></label>
      <label className={labelCls}>Adresse<input value={form.address} onChange={set('address')} className={fieldCls} /></label>

      <div className="bg-[#F3F6FB] rounded-2xl px-5 py-4 flex flex-col gap-1.5">
        <Row label={`${sales.length} bon${sales.length > 1 ? 's' : ''}, ${invoice.lines.length} article${invoice.lines.length > 1 ? 's' : ''}`} value={invoice.gross} />
        {invoice.discount > 0 && <Row label="Remise" value={-invoice.discount} />}
        {invoice.totalTVA > 0 && <Row label="Dont TVA" value={invoice.totalTVA} />}
        <Row label="Droit de timbre" value={invoice.stamp} />
        <Row label="À payer" value={invoice.toPay} big />
      </div>
      {all.some(i => i.kind === 'brought') && <p className="text-[15px] font-bold text-[#52617A]">Les articles reçus du client ne sont pas sur la facture.</p>}
      {sales.some(s => s.dueAmount > 0) && <p className="text-[15px] font-bold text-[#52617A]">Pas encore tout payé. S'il y a une remise à faire, encaissez d'abord.</p>}
      {over && (
        <div className="bg-[#FFF6DA] rounded-2xl p-4 flex flex-col gap-3">
          <p className="text-[16px] font-extrabold">Plus de {CASH_LIMIT} DH en espèces</p>
          {fits.length > 0 && <button onClick={() => onKeep(fits)} className="press min-h-12 px-4 py-2 rounded-xl bg-[#14213D] text-white text-[16px] font-extrabold">Garder {fits.length === 1 ? 'le plus ancien bon' : `les ${fits.length} plus anciens bons`}</button>}
        </div>
      )}
      {problem && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">{problem}</p>}
      <button disabled={saving || !!problem} onClick={create} className="press h-16 shrink-0 rounded-2xl bg-[#FFC107] text-[19px] font-black flex items-center justify-center gap-2.5 disabled:opacity-50"><Printer size={22} /> {saving ? 'Un instant...' : 'Créer et imprimer'}</button>
      <button disabled={invoice.total <= 0} onClick={() => printInvoice({ ...invoice, clientName: client.name, clientICE: client.ice, clientAddress: client.address }, true)} className="press h-12 shrink-0 text-[16px] font-extrabold text-[#0D47A1] underline disabled:opacity-50">Imprimer un exemple, sans numéro</button>
    </Sheet>
  );
}
