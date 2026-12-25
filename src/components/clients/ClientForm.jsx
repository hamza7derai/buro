import { useState } from 'react';
import { useClients } from '../../hooks/useClients';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

export default function ClientForm({ client, onClose, onSaved }) {
  const { addClient, updateClient } = useClients();
  const toast = useToast();
  const [form, setForm] = useState({
    name: client?.name || '', phone: client?.phone || '', ice: client?.ice || '', address: client?.address || '',
    notes: client?.notes || '', discountPercent: client?.discountPercent ? String(client.discountPercent).replace('.', ',') : '',
  });
  const [saving, setSaving] = useState(false);
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    if (!form.name.trim()) { toast('Nom requis', 'error'); return; }
    const percent = parseFloat(form.discountPercent.replace(',', '.')) || 0;
    if (percent < 0 || percent > 100) { toast('La remise doit être entre 0 et 100 %', 'error'); return; }
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer un client', 'error'); return; }
    setSaving(true);
    try {
      const data = {
        name: form.name.trim(), phone: form.phone.trim(), ice: form.ice.trim(), address: form.address.trim(),
        notes: form.notes.trim(), type: form.ice.trim() ? 'business' : client?.type || 'retail',
      };
      const id = client?.id || await addClient(data);
      await updateClient(id, { ...data, discountPercent: percent });
      toast('Client enregistré');
      onSaved(id);
    } catch (err) {
      console.error(err);
      toast("Le client n'a pas été enregistré", 'error');
      setSaving(false);
    }
  }

  return (
    <Sheet title={client ? 'Modifier le client' : 'Nouveau client'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <label className={labelCls}>Nom<input autoFocus value={form.name} onChange={set('name')} className={fieldCls} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelCls}>Téléphone<input inputMode="tel" value={form.phone} onChange={set('phone')} className={fieldCls} /></label>
          <label className={labelCls}>Remise habituelle (%)<input inputMode="decimal" value={form.discountPercent} onChange={set('discountPercent')} placeholder="0" className={fieldCls} /></label>
        </div>
        <label className={labelCls}>ICE (pour une facture)<input inputMode="numeric" value={form.ice} onChange={set('ice')} className={fieldCls} /></label>
        <label className={labelCls}>Adresse<input value={form.address} onChange={set('address')} className={fieldCls} /></label>
        <label className={labelCls}>Notes<input value={form.notes} onChange={set('notes')} className={fieldCls} /></label>
        <button disabled={saving} className="press h-14 rounded-2xl bg-[#FFC107] font-black text-[18px] mt-1 disabled:opacity-50">{saving ? 'Un instant...' : 'Enregistrer'}</button>
      </form>
    </Sheet>
  );
}
