import { useState } from 'react';
import { useClients } from '../../hooks/useClients';
import { useToast } from '../Toast';
import Sheet from './Sheet';
import { fieldCls, labelCls } from './styles';
import Loading from '../Loading';

const flat = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function NewClient({ name, onSaved, onBack }) {
  const { addClient } = useClients();
  const toast = useToast();
  const [form, setForm] = useState({ name, phone: '', ice: '', address: '' });
  const [saving, setSaving] = useState(false);
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    if (!form.name.trim()) { toast('Nom requis', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour ajouter un client', 'error'); return; }
    setSaving(true);
    try {
      const data = {
        name: form.name.trim(), phone: form.phone.trim(), ice: form.ice.trim(), address: form.address.trim(),
        type: form.ice.trim() ? 'business' : 'retail',
      };
      const id = await addClient(data);
      onSaved({ id, ...data });
    } catch (err) {
      console.error(err);
      toast("Le client n'a pas été ajouté", 'error');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <label className={labelCls}>Nom<input autoFocus value={form.name} onChange={set('name')} className={fieldCls} /></label>
      <label className={labelCls}>Téléphone<input inputMode="tel" value={form.phone} onChange={set('phone')} className={fieldCls} /></label>
      <label className={labelCls}>ICE (pour une facture)<input inputMode="numeric" value={form.ice} onChange={set('ice')} className={fieldCls} /></label>
      <label className={labelCls}>Adresse<input value={form.address} onChange={set('address')} className={fieldCls} /></label>
      <div className="grid grid-cols-[1fr_2fr] gap-2.5 pt-1">
        <button type="button" onClick={onBack} className="press h-14 rounded-2xl border border-[#C9D5E8] font-extrabold text-[16px]">Retour</button>
        <button disabled={saving} className="press h-14 rounded-2xl bg-[#FFC107] font-black text-[18px] disabled:opacity-50">Ajouter</button>
      </div>
    </form>
  );
}

export default function ClientPicker({ onPick, onClose, allowNone }) {
  const { clients, loading } = useClients();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const words = flat(q).split(/\s+/).filter(Boolean);
  const found = clients.filter(c => words.every(w => flat(`${c.name} ${c.phone} ${c.ice}`).includes(w)));

  return (
    <Sheet title={adding ? 'Nouveau client' : 'Quel client ?'} onClose={onClose}>
      {adding ? <NewClient name={q} onBack={() => setAdding(false)} onSaved={onPick} /> : (
        <>
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, téléphone ou ICE" aria-label="Chercher un client" className={fieldCls} />
          <div className="flex flex-col gap-2 max-h-[46vh] overflow-y-auto">
            {allowNone && !q && <button onClick={() => onPick(null)} className="press shrink-0 min-h-[52px] rounded-xl bg-[#F3F6FB] px-4 text-left text-[17px] font-extrabold">Client comptoir</button>}
            {loading && <p className="text-[16px] font-bold text-[#52617A] py-3"><Loading /></p>}
            {found.slice(0, 40).map(c => (
              <button key={c.id} onClick={() => onPick({ id: c.id, name: c.name, phone: c.phone || '', ice: c.ice || '', address: c.address || '', type: c.type || 'retail' })} className="press shrink-0 rounded-xl bg-[#F3F6FB] px-4 py-2.5 text-left">
                <span className="block text-[17px] font-extrabold">{c.name}</span>
                <span className="block text-[14px] font-bold text-[#52617A]">{[c.phone, c.ice && `ICE ${c.ice}`].filter(Boolean).join(' · ') || 'sans téléphone'}</span>
              </button>
            ))}
            {!loading && !found.length && <p className="text-[16px] font-bold text-[#52617A] py-3">Aucun client trouvé.</p>}
          </div>
          <button onClick={() => setAdding(true)} className="press h-14 rounded-2xl bg-[#0D47A1] text-white font-extrabold text-[17px]">Nouveau client</button>
        </>
      )}
    </Sheet>
  );
}
