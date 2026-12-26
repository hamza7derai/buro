import { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useDelivery } from '../hooks/useDelivery';
import Sheet from './caisse/Sheet';
import Num from './purchases/Num';
import { useToast } from './Toast';

export default function DeliveryPrices({ onClose }) {
  const saved = useDelivery();
  const [changes, setChanges] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const v = { ...saved, ...changes };
  const set = data => setChanges(c => ({ ...c, ...data }));
  const price = (key, text) => <label className="min-h-14 flex items-center gap-3 text-[17px] font-extrabold"><span className="flex-1">{text}</span><span className="w-[92px]"><Num label={text} value={v[key]} onChange={n => set({ [key]: n || 0 })} className="!h-12" /></span><span>DH</span></label>;

  async function save() {
    setBusy(true);
    try { await setDoc(doc(db, 'settings', 'delivery'), { home: v.home, cities: v.cities, city: v.city, far: v.far }); toast('Prix enregistrés'); onClose(); }
    catch (err) { console.error(err); toast('Pas enregistré. Réessayez.', 'error'); setBusy(false); }
  }
  return (
    <Sheet title="Prix de livraison" onClose={onClose}>
      {price('home', 'Marrakech')}
      <label className="min-h-14 px-4 rounded-2xl bg-[#F3F6FB] flex items-center gap-3 text-[17px] font-extrabold cursor-pointer"><input type="checkbox" checked={v.cities} onChange={e => set({ cities: e.target.checked })} className="w-6 h-6 accent-[#0D47A1]" /> Livrer les autres villes</label>
      {v.cities && <>{price('city', 'Grandes villes')}{price('far', 'Autres villes')}<p className="text-[15px] font-bold text-[#52617A]">Le client paie ce prix en entier. Les listes scolaires restent à Marrakech.</p></>}
      <button disabled={busy} onClick={save} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-50">{busy ? 'Un instant...' : 'Enregistrer'}</button>
    </Sheet>
  );
}
