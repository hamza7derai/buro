import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { payBons } from '../../hooks/useAccounts';
import { sumDue } from '../../lib/accounts';
import { formatPrice } from '../../lib/pricing';
import { useToast } from '../Toast';
import Sheet from '../caisse/Sheet';
import { fieldCls, labelCls } from '../caisse/styles';

const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const cents = n => Math.round(n * 100) / 100;
const clean = v => v.replace(/[^\d.,]/g, '');
const shown = n => String(n).replace('.', ',');

export default function PaySheet({ client, bons, onClose, onDone }) {
  const { user, userData } = useAuth();
  const toast = useToast();
  const due = sumDue(bons);
  const usual = due > 0 && client.discountPercent ? client.discountPercent : 0;
  const [percent, setPercent] = useState(usual ? shown(usual) : '');
  const [discountText, setDiscountText] = useState(usual ? shown(cents(due * usual / 100)) : '');
  const [cashText, setCashText] = useState('');
  const [saving, setSaving] = useState(false);

  const discount = cents(num(discountText));
  const target = cents(due - discount);
  const cash = target <= 0 || cashText === '' ? target : cents(num(cashText));
  const left = cents(target - cash);
  const problem = discount > Math.max(due, 0) ? 'La remise dépasse le total' : cash > target ? 'Plus que ce qui reste à payer' : '';

  async function save() {
    if (problem) return;
    if (!navigator.onLine) { toast('Il faut internet pour encaisser un compte', 'error'); return; }
    setSaving(true);
    try {
      onDone(await payBons({ client, bons, discount, cash, by: userData?.displayName || user?.email || '' }));
    } catch (err) {
      console.error(err);
      const changed = err.message === 'changed';
      toast(changed ? 'Un bon a changé entre-temps. Vérifiez et recommencez.' : "Rien n'a été enregistré. Réessayez.", 'error');
      setSaving(false);
      if (changed) onClose();
    }
  }

  return (
    <Sheet title={due < 0 ? `Rendre à ${client.name}` : `Paiement de ${client.name}`} onClose={onClose}>
      <div className="flex justify-between items-baseline text-[17px] font-bold"><span>{bons.length} bon{bons.length > 1 ? 's' : ''}</span><span className="text-[26px] font-black tabular-nums">{formatPrice(due)}</span></div>
      {due > 0 && (
        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <label className={labelCls}>Remise (%)<input inputMode="decimal" value={percent} onChange={e => { const v = clean(e.target.value); setPercent(v); setDiscountText(v ? shown(cents(due * num(v) / 100)) : ''); }} placeholder="0" className={fieldCls} /></label>
          <label className={labelCls}>ou en DH<input inputMode="decimal" value={discountText} onChange={e => { setDiscountText(clean(e.target.value)); setPercent(''); }} placeholder="0" className={fieldCls} /></label>
        </div>
      )}
      <div className="bg-[#F3F6FB] rounded-2xl px-5 py-4 flex justify-between items-baseline gap-3"><span className="text-[17px] font-extrabold">{target < 0 ? 'À donner au client' : 'À payer'}</span><span className="text-[32px] leading-none font-black tabular-nums whitespace-nowrap">{formatPrice(Math.abs(target))}</span></div>
      {target > 0 && <label className={labelCls}>Payé maintenant (DH)<input inputMode="decimal" value={cashText} onChange={e => setCashText(clean(e.target.value))} placeholder={shown(target)} className={fieldCls} /></label>}
      {problem && <p role="alert" className="text-[16px] font-extrabold text-[#B3261E]">{problem}</p>}
      {discount > 0 && bons.some(b => b.invoiceNumber) && <p className="text-[15px] font-bold text-[#A33B00]">Un de ces bons a déjà une facture : la remise n'y sera pas.</p>}
      {!problem && left > 0 && <p className="bg-[#FFF6DA] rounded-xl px-4 py-3 flex justify-between text-[17px] font-extrabold"><span>Restera à payer</span><span className="tabular-nums">{formatPrice(left)}</span></p>}
      <button disabled={saving || !!problem} onClick={save} className="press h-16 rounded-2xl bg-[#FFC107] text-[20px] font-black disabled:opacity-50">{saving ? 'Un instant...' : target < 0 ? 'Confirmer' : 'Encaisser'}</button>
    </Sheet>
  );
}
