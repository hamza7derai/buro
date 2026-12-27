import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import Dot from '../components/Dot';
import Loading from '../components/Loading';
import Sheet from '../components/caisse/Sheet';
import { fieldCls, labelCls } from '../components/caisse/styles';
import { useToast } from '../components/Toast';
import { useHours, useNow } from '../hooks/useHours';
import { checkHours, DAYS, datesText, hoursLines, isoDay, rangesText, statusNow } from '../lib/hours';

const time = 'h-12 w-full min-w-0 rounded-xl border border-[#C9D5E8] bg-white px-2.5 text-[17px] font-extrabold text-center tabular-nums outline-none focus:border-[#0D47A1]';
const link = 'press min-h-11 text-[15px] font-extrabold text-[#0D47A1] flex items-center gap-1.5';

// One or two openings in a day; none = closed.
function Ranges({ name, value, onChange }) {
  const set = (i, data) => onChange(value.map((r, n) => (n === i ? { ...r, ...data } : r)));
  return (
    <div className="flex flex-col gap-2">
      {value.map((r, i) => (
        <div key={i} className="flex items-center gap-2 text-[16px] font-bold">
          <input type="time" value={r.from} onChange={e => set(i, { from: e.target.value })} aria-label={`${name}, ${i ? 'rouvre' : 'ouvre'} à`} className={time} />
          <span>à</span>
          <input type="time" value={r.to} onChange={e => set(i, { to: e.target.value })} aria-label={`${name}, ferme à${i ? ' (deuxième fois)' : ''}`} className={time} />
          <button type="button" disabled={!i} onClick={() => onChange(value.slice(0, 1))} aria-label={`${name}, enlever la deuxième ouverture`} className="press w-11 h-11 shrink-0 grid place-items-center text-[#52617A] disabled:hidden"><Trash2 size={19} /></button>
        </div>
      ))}
      {value.length === 1 && <button type="button" onClick={() => onChange([...value, { from: '', to: '' }])} aria-label={`${name}, ajouter une deuxième ouverture`} className={link}><Plus size={17} strokeWidth={3} /> Fermeture au milieu du jour</button>}
    </div>
  );
}

const Closed = ({ name, on, onChange }) => <label className="min-h-11 flex items-center gap-2.5 text-[16px] font-extrabold cursor-pointer"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} aria-label={`${name} fermé`} className="w-6 h-6 accent-[#0D47A1]" /> Fermé</label>;

// Ready to correct. Ramadan 2027 is expected from 8 February to 9 March.
const KINDS = [
  ['Ramadan', { start: '2027-02-08', end: '2027-03-09', ranges: [{ from: '09:00', to: '17:30' }, { from: '21:30', to: '00:00' }] }],
  ['Été', { ranges: [{ from: '08:30', to: '00:00' }] }],
  ['Jour férié', { ranges: [] }],
];

function PeriodSheet({ period, onSave, onClose }) {
  const toast = useToast();
  const [p, setP] = useState(period || { name: '', start: '', end: '', ranges: [{ from: '09:00', to: '23:00' }] });
  const [busy, setBusy] = useState(false);
  const set = data => setP(old => ({ ...old, ...data }));
  const today = isoDay(new Date());
  async function save(e) {
    e.preventDefault();
    const last = p.end || p.start;
    const wrong = !p.start ? 'Choisissez la date' : last < p.start ? 'La fin est avant le début' : checkHours(p.ranges);
    if (wrong) { toast(wrong, 'error'); return; }
    setBusy(true);
    if (await onSave({ name: p.name.trim(), start: p.start, end: last, ranges: p.ranges })) onClose(); else setBusy(false);
  }
  return (
    <Sheet title={period ? 'Modifier la période' : 'Horaires spéciaux'} onClose={busy ? () => {} : onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        {!period && <div className="flex flex-wrap gap-2">{KINDS.map(([name, data]) => <button key={name} type="button" aria-pressed={p.name === name} onClick={() => set({ name, ...data, ...(data.start && data.end >= today ? {} : { start: p.start, end: p.end }) })} className={`press min-h-12 px-4 rounded-xl text-[16px] font-extrabold ${p.name === name ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#0D47A1]'}`}>{name}</button>)}</div>}
        <label className={labelCls}>Nom, visible sur le site<input value={p.name} onChange={e => set({ name: e.target.value })} placeholder="Ramadan" className={fieldCls} /></label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={labelCls}>Du<input type="date" value={p.start} onChange={e => set({ start: e.target.value })} className={`${fieldCls} !px-2.5 !text-[16px]`} /></label>
          <label className={labelCls}>Au<input type="date" value={p.end} min={p.start} onChange={e => set({ end: e.target.value })} className={`${fieldCls} !px-2.5 !text-[16px]`} /></label>
        </div>
        <div>
          <div className="flex items-center justify-between"><span className="text-[17px] font-black">Tous les jours</span><Closed name="Période" on={!p.ranges.length} onChange={off => set({ ranges: off ? [] : [{ from: '09:00', to: '23:00' }] })} /></div>
          <Ranges name="Période" value={p.ranges} onChange={ranges => set({ ranges })} />
        </div>
        <button disabled={busy} className="press h-16 rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-60">{busy ? 'Un instant...' : 'Enregistrer'}</button>
      </form>
    </Sheet>
  );
}

function Editor({ hours }) {
  const toast = useToast();
  const now = useNow();
  const [days, setDays] = useState(null); // changed here, not saved yet
  const [sheet, setSheet] = useState(null); // {} or { i, period }
  const [busy, setBusy] = useState(false);
  const week = days || hours.days;
  const setDay = (key, ranges) => setDays({ ...week, [key]: ranges });
  const { open, text } = statusNow(hours, now);

  async function write(data, done) {
    if (!navigator.onLine) { toast('Il faut internet pour enregistrer', 'error'); return false; }
    try { await setDoc(doc(db, 'settings', 'hours'), { days: hours.days, periods: hours.periods, ...data }); toast(done); return true; }
    catch (err) { console.error(err); toast('Pas enregistré. Publiez les nouvelles règles, puis réessayez.', 'error'); return false; }
  }
  async function saveWeek() {
    const bad = DAYS.map(([key, name]) => [name, checkHours(week[key] || [])]).find(([, w]) => w);
    if (bad) { toast(`${bad[0]} : ${bad[1].toLowerCase()}`, 'error'); return; }
    setBusy(true);
    if (await write({ days: week }, 'Horaires enregistrés')) setDays(null);
    setBusy(false);
  }
  const savePeriod = (i, p) => write({ periods: (i == null ? [...hours.periods, p] : hours.periods.map((x, n) => (n === i ? p : x))).sort((a, b) => (a.start < b.start ? -1 : 1)) }, 'Période enregistrée');
  const removePeriod = i => { if (window.confirm(`Supprimer « ${hours.periods[i].name || datesText(hours.periods[i])} » ?`)) write({ periods: hours.periods.filter((_, n) => n !== i) }, 'Période supprimée'); };

  return (
    <>
      <section className="bg-white rounded-2xl p-5">
        <h2 className="text-[15px] font-bold text-[#52617A]">Ce que le client lit maintenant</h2>
        <p className={`mt-1 text-[24px] font-black leading-tight ${open ? 'text-[#1B6B3A]' : ''}`}>{text}</p>
        {hoursLines(hours, now).map(l => <p key={l} className="mt-0.5 text-[16px] font-bold">{l}</p>)}
      </section>

      <section className="bg-white rounded-2xl p-5">
        <h2 className="text-[20px] font-black">La semaine</h2>
        <ul>{DAYS.map(([key, name], n) => {
          const list = week[key] || [];
          return (
            <li key={key} className="py-3 border-t border-[#E4EAF4] first:border-0 md:grid md:grid-cols-[210px_1fr] md:gap-5 md:items-start">
              <div className="flex items-center justify-between md:min-h-12"><span className="text-[17px] font-extrabold">{name}</span><Closed name={name} on={!list.length} onChange={off => setDay(key, off ? [] : [{ from: '09:00', to: '23:00' }])} /></div>
              <div>
                <Ranges name={name} value={list} onChange={r => setDay(key, r)} />
                {n === 0 && <button type="button" onClick={() => setDays(Object.fromEntries(DAYS.map(([k]) => [k, list.map(r => ({ ...r }))])))} className={link}>Mettre pareil tous les jours</button>}
              </div>
            </li>
          );
        })}</ul>
        {days && <div className="sticky bottom-0 -mx-5 -mb-5 px-5 py-3 bg-white border-t border-[#C9D5E8] rounded-b-2xl flex gap-2.5">
          <button disabled={busy} onClick={() => setDays(null)} className="press h-14 px-5 rounded-2xl bg-[#EAF0FA] text-[#0D47A1] text-[17px] font-extrabold">Annuler</button>
          <button disabled={busy} onClick={saveWeek} className="press h-14 flex-1 rounded-2xl bg-[#FFC107] text-[18px] font-black disabled:opacity-60">{busy ? 'Un instant...' : 'Enregistrer'}</button>
        </div>}
      </section>

      <section className="bg-white rounded-2xl p-5">
        <h2 className="text-[20px] font-black">Horaires spéciaux</h2>
        <p className="mt-1 text-[15px] font-bold text-[#52617A]">Ramadan, été, jour férié. Ils remplacent la semaine entre deux dates, puis tout revient comme avant.</p>
        <ul className="mt-2">{hours.periods.map((p, i) => (
          <li key={`${p.start}${i}`} className={`py-2 border-t border-[#E4EAF4] flex items-center gap-1 ${p.end < isoDay(now) ? 'opacity-55' : ''}`}>
            <div className="flex-1 min-w-0"><p className="text-[17px] font-extrabold">{p.name || datesText(p)}</p><p className="text-[15px] font-bold text-[#52617A]">{p.name && `${datesText(p)}, `}{rangesText(p.ranges)}{p.end < isoDay(now) && ', terminé'}</p></div>
            <button onClick={() => setSheet({ i, period: p })} aria-label={`Modifier ${p.name || datesText(p)}`} className="press w-11 h-11 grid place-items-center text-[#0D47A1]"><Pencil size={20} /></button>
            <button onClick={() => removePeriod(i)} aria-label={`Supprimer ${p.name || datesText(p)}`} className="press w-11 h-11 grid place-items-center text-[#B3261E]"><Trash2 size={20} /></button>
          </li>
        ))}</ul>
        <button onClick={() => setSheet({})} className="press mt-3 min-h-12 px-5 rounded-xl bg-[#EAF0FA] text-[#0D47A1] text-[16px] font-extrabold flex items-center gap-2"><Plus size={20} strokeWidth={2.8} /> Ajouter une période</button>
      </section>
      {sheet && <PeriodSheet period={sheet.period} onSave={p => savePeriod(sheet.i, p)} onClose={() => setSheet(null)} />}
    </>
  );
}

export default function HoursPage() {
  const { hours, loading, failed } = useHours();
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 py-6 md:px-8"><div className="max-w-[760px] mx-auto"><h1 className="text-[28px] font-black leading-none tracking-tight">Horaires<Dot /></h1></div></header>
      <main className="max-w-[760px] md:max-w-[824px] mx-auto px-3.5 md:px-8 py-4 flex flex-col gap-3">
        {failed && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">Publiez les nouvelles règles, puis rechargez la page.</p>}
        {loading ? <div className="py-12 text-center"><Loading /></div> : <Editor hours={hours} />}
      </main>
    </div>
  );
}
