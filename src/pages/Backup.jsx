import { useState } from 'react';
import { Download } from 'lucide-react';
import Dot from '../components/Dot';
import { buildBackup, downloadJson, moveCosts } from '../lib/backup';

const LABELS = {
  products: 'Produits', packs: 'Listes', sales: 'Ventes', orders: 'Commandes du site', bags: 'Sacs', services: 'Services', clients: 'Clients', payments: 'Paiements des clients',
  invoices: 'Factures', suppliers: 'Fournisseurs', arrivals: 'Arrivages',
};
const KEY = 'younasser_last_backup'; // this browser only
const readLast = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
const ago = n => (n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`);
const dayOf = t => new Date(t).setHours(0, 0, 0, 0);
// Buy prices still written where the public can read them.
const leaking = data => (data.products || []).some(p => p.data.basePriceCost != null || (p.variants || []).some(v => v.data.priceCost != null));

const bad = 'bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold';

export default function Backup() {
  const [busy, setBusy] = useState('');
  const [last, setLast] = useState(readLast);
  const [done, setDone] = useState(null); // { counts, failed, leaks }
  const [error, setError] = useState('');

  async function save() {
    setError(''); setDone(null); setBusy('Lecture des données...');
    try {
      const r = await buildBackup(name => setBusy(LABELS[name] ? `Lecture : ${LABELS[name]}` : 'Lecture des données...'));
      downloadJson(r, `younasser-sauvegarde-${r.createdAt.slice(0, 16).replace(/[:T]/g, '-')}.json`);
      setDone({ counts: r.counts, failed: r.failed, leaks: leaking(r.data) });
      if (!r.failed.length) { const now = Date.now(); setLast(now); try { localStorage.setItem(KEY, now); } catch { /* private window */ } }
    } catch (err) { console.error(err); setError("La sauvegarde n'a pas marché. Vérifiez internet et recommencez."); } finally { setBusy(''); }
  }

  async function hide() {
    setError(''); setBusy('Un instant...');
    try {
      const r = await moveCosts((n, total) => setBusy(`${n} produits sur ${total}`));
      if (r.remaining) setError(`${r.remaining} produits restent à protéger. Recommencez.`);
      else setDone(d => ({ ...d, leaks: false }));
    } catch (err) { console.error(err); setError("Ça s'est arrêté. Rien n'est perdu, recommencez."); } finally { setBusy(''); }
  }

  const days = last ? Math.round((dayOf(Date.now()) - dayOf(last)) / 864e5) : null;
  const late = days === null || days > 7;
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 pt-6 pb-6 md:px-8">
        <div className="max-w-[760px] mx-auto flex flex-col gap-4">
          <h1 className="text-[28px] font-black leading-none tracking-tight">Sauvegarde<Dot /></h1>
          <div><p className="text-[16px] font-bold text-[#DCE8FA]">Dernière copie sur cet appareil</p><p className={`text-[34px] font-black leading-tight tracking-tight ${late ? 'text-[#FFC107]' : ''}`}>{days === null ? 'Jamais' : ago(days).replace(/^./, c => c.toUpperCase())}</p></div>
          <button onClick={save} disabled={!!busy} className="press min-h-[60px] px-6 rounded-2xl bg-[#FFC107] text-[#14213D] text-[19px] font-black flex items-center justify-center gap-2.5 md:self-start disabled:opacity-80"><Download size={23} /> <span aria-live="polite">{busy || 'Télécharger une copie'}</span></button>
        </div>
      </header>
      <main className="max-w-[760px] md:max-w-[824px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        {error && <p role="alert" className={bad}>{error}</p>}
        {done?.failed.length > 0 && <p role="alert" className={bad}>Copie incomplète. Pas lus : {done.failed.join(', ')}. Publiez les règles, puis recommencez.</p>}
        {done && (
          <section className="bg-white rounded-2xl px-[18px] py-4">
            <h2 className="text-[19px] font-black">{done.failed.length ? 'Dans la copie' : 'Copie complète'}</h2>
            <ul className="mt-1.5 tabular-nums">{Object.entries(LABELS).filter(([k]) => done.counts[k]).map(([k, l]) => <li key={k} className="py-2.5 border-t border-[#E4EAF4] flex justify-between text-[17px] font-bold"><span>{l}</span><b className="font-black">{done.counts[k]}</b></li>)}</ul>
          </section>
        )}
        {done?.leaks && (
          <section className="bg-[#FFF1C2] rounded-2xl px-[18px] py-4 flex flex-col gap-3">
            <p className="text-[17px] font-extrabold leading-snug">Des prix d'achat sont encore visibles par le public.</p>
            <button onClick={hide} disabled={!!busy} className="press self-start min-h-12 px-5 rounded-xl bg-[#14213D] text-white text-[16px] font-extrabold disabled:opacity-60">Les cacher</button>
          </section>
        )}
        <section className="bg-white rounded-2xl px-[18px] py-4 text-[17px] font-bold leading-snug flex flex-col gap-2.5">
          <p>Une copie par semaine, et avant chaque grand changement.</p>
          <p>Gardez le fichier en privé : il contient les prix d'achat et les téléphones des clients.</p>
          <p>Les photos ne sont pas dans le fichier.</p>
        </section>
      </main>
    </div>
  );
}
