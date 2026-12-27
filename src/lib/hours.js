// Opening hours. Pure, and without imports: scripts/pages.js uses it too.
// /settings/hours = { days: { mon: [{ from, to }], ... }, periods: [{ name, start, end, ranges }] }
// No range = closed. `to` before `from` = after midnight. A period (Ramadan,
// summer, a closed day) replaces the normal week, the same hours every day.
export const DAYS = [['mon', 'Lundi'], ['tue', 'Mardi'], ['wed', 'Mercredi'], ['thu', 'Jeudi'], ['fri', 'Vendredi'], ['sat', 'Samedi'], ['sun', 'Dimanche']];
const day = (from, to) => [{ from, to }];
export const HOURS = {
  days: { mon: day('09:00', '23:00'), tue: day('09:00', '23:00'), wed: day('09:00', '23:00'), thu: day('09:00', '23:00'), fri: day('09:00', '23:00'), sat: day('09:00', '23:00'), sun: day('10:00', '22:00') },
  periods: [],
};

const pad = n => String(n).padStart(2, '0');
export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const end = r => minutes(r.to) + (minutes(r.to) <= minutes(r.from) ? 1440 : 0);
const move = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const keyOf = d => DAYS[(d.getDay() + 6) % 7][0];

export const hourText = t => (t === '00:00' ? 'minuit' : t === '12:00' ? 'midi' : `${Number(t.slice(0, 2))}h${t.slice(3) === '00' ? '' : t.slice(3)}`);
export const rangesText = list => (list?.length ? list.map(r => `${hourText(r.from)} à ${hourText(r.to)}`).join(' et ') : 'fermé');

const periodOn = (hours, date) => (hours.periods || []).find(p => p.start <= isoDay(date) && isoDay(date) <= p.end) || null;
export const rangesOn = (hours, date) => (periodOn(hours, date)?.ranges ?? hours.days?.[keyOf(date)]) || [];

// { open, text }: "Ouvert jusqu'à 23h", "Fermé, ouvre à 10h", "Fermé, ouvre lundi à 9h".
export function statusNow(hours, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  const late = rangesOn(hours, move(now, -1)).find(r => end(r) > 1440 && m < end(r) - 1440);
  const here = late || rangesOn(hours, now).find(r => minutes(r.from) <= m && m < end(r));
  if (here) return { open: true, text: `Ouvert jusqu'à ${hourText(here.to)}` };
  for (let n = 0; n < 8; n++) {
    const d = move(now, n);
    const next = [...rangesOn(hours, d)].sort((a, b) => minutes(a.from) - minutes(b.from)).find(r => n || minutes(r.from) > m);
    if (next) return { open: false, text: `Fermé, ouvre ${n === 0 ? '' : n === 1 ? 'demain ' : `${DAYS[(d.getDay() + 6) % 7][1].toLowerCase()} `}à ${hourText(next.from)}` };
  }
  return { open: false, text: 'Fermé' };
}

// "Lundi au samedi, 9h à 23h", "Dimanche, 10h à 22h".
export function weekText(days) {
  const groups = [];
  DAYS.forEach(([key, name]) => {
    const text = rangesText(days?.[key]);
    const last = groups.at(-1);
    if (last?.text === text) last.names.push(name); else groups.push({ text, names: [name] });
  });
  return groups.map(({ text, names }) => `${names.length === 7 ? 'Tous les jours' : names.length === 1 ? names[0] : `${names[0]} ${names.length === 2 ? 'et' : 'au'} ${names.at(-1).toLowerCase()}`}, ${text}`);
}
const date = iso => `${Number(iso.slice(8))} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][Number(iso.slice(5, 7)) - 1]}`;
export const datesText = p => (p.start === p.end ? `Le ${date(p.start)}` : `Du ${date(p.start)} au ${date(p.end)}`);

// What a client reads: today's period, or the week and what changes within 7 days.
export function hoursLines(hours, now = new Date()) {
  const on = periodOn(hours, now);
  if (on) return [`${on.name ? `${on.name}, ` : ''}${on.start === on.end ? "aujourd'hui" : 'tous les jours'} : ${rangesText(on.ranges)}`];
  const soon = (hours.periods || []).filter(p => p.start > isoDay(now) && p.start <= isoDay(move(now, 7))).sort((a, b) => (a.start < b.start ? -1 : 1));
  return [...weekText(hours.days), ...soon.map(p => `${datesText(p)}${p.name ? ` (${p.name})` : ''} : ${rangesText(p.ranges)}`)];
}

export function checkHours(ranges) {
  if (ranges.some(r => !/^\d\d:\d\d$/.test(r.from) || !/^\d\d:\d\d$/.test(r.to))) return 'Il manque une heure';
  if (ranges.some(r => r.from === r.to)) return "L'ouverture et la fermeture sont à la même heure";
  if (ranges.length > 1 && (minutes(ranges[1].from) <= minutes(ranges[0].from) || end(ranges[0]) > minutes(ranges[1].from))) return 'La deuxième ouverture doit être après la première fermeture';
  return '';
}

// For Google (schema.org).
export function hoursForGoogle(hours, now = new Date()) {
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const spec = (r, more) => ({ '@type': 'OpeningHoursSpecification', opens: r.from, closes: r.to, ...more });
  return {
    openingHoursSpecification: DAYS.flatMap(([key], i) => (hours.days?.[key] || []).map(r => spec(r, { dayOfWeek: names[i] }))),
    ...((hours.periods || []).some(p => p.end >= isoDay(now)) && { specialOpeningHoursSpecification: hours.periods.filter(p => p.end >= isoDay(now)).flatMap(p => (p.ranges?.length ? p.ranges : [{ from: '00:00', to: '00:00' }]).map(r => spec(r, { validFrom: p.start, validThrough: p.end }))) }),
  };
}
