import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useOrderNotifications } from '../context/OrderNotificationsContext';
import Thumb from '../components/Thumb';
import { useBags } from '../hooks/useBags';
import { useCategories } from '../hooks/useCategories';
import { useProducts } from '../hooks/useProducts';
import { useStats } from '../hooks/useStats';
import { missingOf } from '../lib/bags';
import { startOf } from '../lib/day';
import { currentSchoolYear } from '../lib/schoolLists';
import { dateOf, FEE, periodOf, rank, sameSpan, sleeping, sumDays, toPlan } from '../lib/stats';
import Dot from '../components/Dot';
import { isServiceId } from '../lib/services';
import Loading from '../components/Loading';

const KINDS = [['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année scolaire']];
const FEW = 5;
const card = 'bg-white rounded-[18px]';
const s = n => (n > 1 ? 's' : '');
// Whole dirhams: easier to compare.
const dh = n => `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')}\u00a0DH`;
const day = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const Title = ({ children, note }) => <><h2 className="text-[21px] font-black tracking-tight">{children}</h2><p className="mt-0.5 mb-3 min-h-6 text-[16px] font-bold text-[#52617A] leading-snug">{note}</p></>;
const Empty = ({ children }) => <p className={`${card} px-5 py-8 text-[17px] font-bold leading-snug text-[#52617A]`}>{children}</p>;

function useCostOf() {
  const { products, getCost } = useProducts();
  return useMemo(() => {
    const byId = new Map(products.map(p => [p.id, p]));
    return key => {
      const [id, variant] = key.split('~');
      const p = byId.get(id);
      return getCost(p || { id }, variant ? { id: variant } : null) || (p?.setParts || []).reduce((t, x) => t + getCost(byId.get(x) || { id: x }), 0);
    };
  }, [products, getCost]);
}

function Period({ stats, kind, back, bar, setKind, setBack, setBar, now, chosen, gain, unknown }) {
  const { days, from } = stats;
  const period = periodOf(kind, back, now);
  const tomorrow = new Date(startOf(now).getTime() + 86400000);
  const bars = period.bars.map(b => ({ ...b, sold: sumDays(days, b.from, b.to).sold, old: sumDays(days, b.oldFrom, b.oldTo).sold }));
  const old = from <= bars.at(-1).oldTo && bars.some(b => b.old); // something to compare with
  const top = Math.max(1, ...bars.map(b => Math.max(b.sold, old ? b.old : 0)));
  const x = bar == null ? null : bars[bar];
  const span = sameSpan(period, now);
  const before = x ? x.old : sumDays(days, span.from, span.to).sold;
  const gap = before > 0 && !x ? Math.round((chosen.sold - before) / before * 100) : null;
  const compare = !old || from > span.from ? 'Pas encore de période complète avant, pour comparer' : `${period.before}${x || span.whole ? '' : ', au même jour'} : ${dh(before)}${gap === null ? '' : ` (${gap > 0 ? '+' : ''}${gap} %)`}`;
  const arrow = 'press w-12 h-12 grid place-items-center rounded-[13px] bg-[#2A5DB0] disabled:opacity-40';

  return (
    <section aria-label="Ventes et bénéfice" className="bg-[#0D47A1] text-white px-[18px] pt-4 pb-5 lg:rounded-[22px] lg:p-6 flex flex-col gap-4">
      <div role="group" aria-label="Période" className="flex flex-wrap gap-2">{KINDS.map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setBack(0); setBar(null); }} className={`press min-h-12 px-4 rounded-[13px] text-[16px] font-extrabold ${kind === k ? 'bg-white text-[#0D47A1]' : 'bg-[#2A5DB0]'}`}>{l}</button>)}</div>
      <div className="flex flex-col lg:flex-row lg:items-end gap-x-12 gap-y-5">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2"><button aria-label="Période d'avant" disabled={period.bars[0].from <= from} onClick={() => { setBack(back + 1); setBar(null); }} className={arrow}><ChevronLeft size={24} /></button><p className="flex-1 lg:flex-none lg:min-w-[250px] text-center text-[17px] font-extrabold">{x ? `${x.label}, ` : ''}{period.title}</p><button aria-label="Période d'après" disabled={!back} onClick={() => { setBack(back - 1); setBar(null); }} className={arrow}><ChevronRight size={24} /></button></div>
          <div className="mt-3 flex flex-wrap gap-x-9 gap-y-2 tabular-nums" aria-live="polite">
            <p className="text-[40px] lg:text-[48px] font-black leading-[1.1] tracking-tighter whitespace-nowrap">{dh(chosen.sold)}<span className="block text-[16px] font-bold tracking-normal text-[#DCE8FA]">vendus, {chosen.count} vente{s(chosen.count)}</span></p>
            <p className="text-[40px] lg:text-[48px] font-black leading-[1.1] tracking-tighter whitespace-nowrap text-[#FFC107]">{dh(gain)}<span className="block text-[16px] font-bold tracking-normal text-[#DCE8FA]">de bénéfice</span></p>
          </div>
          <p className="mt-2.5 text-[16px] font-bold text-[#DCE8FA] leading-snug">{compare}</p>
          {unknown > 0.5 && <p className="mt-1 text-[15px] font-bold text-[#DCE8FA] leading-snug">{dh(unknown)} vendus sans prix d'achat, pas comptés dans le bénéfice.</p>}
        </div>
        <div className="lg:w-[52%] min-w-0">
          <div role="group" aria-label="Ventes par partie" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
            {bars.map((b, i) => {
              const on = i === bar; const text = `${b.label} : ${dh(b.sold)}${old ? `, avant ${dh(b.old)}` : ''}`; const slim = bars.length > 7;
              return (
                <button key={b.label} aria-pressed={on} aria-label={text} title={text} disabled={b.from >= tomorrow} onClick={() => setBar(on ? null : i)} className={`h-[160px] flex flex-col justify-end items-center gap-1.5 ${slim ? 'text-[13px]' : 'text-[15px]'} ${on ? 'font-black' : 'font-bold text-[#DCE8FA]'}`}>
                  <span className="flex items-end gap-0.5">
                    {old && <span className={`${slim ? 'w-2 lg:w-3.5' : 'w-3.5'} rounded-t-[4px] bg-[#7FA6DE]`} style={{ height: Math.max(2, Math.round(b.old / top * 122)) }} />}
                    <span className={`${slim ? 'w-2.5 lg:w-4' : 'w-[18px]'} rounded-t-[4px] transition-[height] ${bar == null || on ? 'bg-[#FFC107]' : 'bg-[#C9A227]'}`} style={{ height: Math.max(2, Math.round(Math.max(0, b.sold) / top * 122)) }} />
                  </span>{slim ? <><span className="lg:hidden">{b.label[0]}</span><span className="hidden lg:inline">{b.label}</span></> : b.label}
                </button>
              );
            })}
          </div>
          {old && <p className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[15px] font-bold"><span className="flex items-center gap-2"><i className="w-3.5 h-3.5 rounded bg-[#FFC107]" />{period.title}</span><span className="flex items-center gap-2"><i className="w-3.5 h-3.5 rounded bg-[#7FA6DE]" />{period.before}</span></p>}
        </div>
      </div>
    </section>
  );
}

function Earns({ chosen, costOf }) {
  const { products } = useProducts();
  const { getCategoryName } = useCategories();
  const [by, setBy] = useState('shelf');
  const [all, setAll] = useState(false);
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const nameOf = {
    shelf: p => (p.isManuel ? 'Manuels scolaires' : getCategoryName(p.categoryPath?.[0] || p.categoryId) || 'Sans catégorie'),
    brand: p => (p.isManuel ? p.manuelInfo?.edition : p.isBook ? p.bookInfo?.publisher : p.brand) || 'Sans marque',
  };
  const { groups } = rank(chosen.p, k => { if (k === FEE) return 'Livraison'; if (isServiceId(k)) return 'Services'; const p = byId.get(k.split('~')[0]); return p ? nameOf[by](p) : 'Autres articles'; }, costOf);
  const top = Math.max(1, ...groups.map(g => g.gain));
  return (
    <section className="min-w-0"><Title note="Bénéfice de la période choisie">Ce qui rapporte le plus</Title>
      <div className={`${card} p-[18px]`}>
        <div role="group" aria-label="Classer par" className="flex gap-2 mb-4">{[['shelf', 'Catégories'], ['brand', 'Éditeurs et marques']].map(([k, l]) => <button key={k} aria-pressed={by === k} onClick={() => { setBy(k); setAll(false); }} className={`press min-h-[46px] px-4 rounded-xl text-[16px] font-extrabold ${by === k ? 'bg-[#14213D] text-white' : 'bg-[#EAF0FA]'}`}>{l}</button>)}</div>
        {!groups.length && <p className="py-6 text-center text-[17px] font-extrabold">Rien de vendu</p>}
        <ul className="flex flex-col gap-4">{groups.slice(0, all ? 200 : FEW).map(g => (
          <li key={g.name}>
            <p className="flex justify-between gap-3 text-[17px] font-extrabold leading-snug"><bdi className="min-w-0">{g.name}</bdi><b className={`font-black whitespace-nowrap tabular-nums ${g.gain < 0 ? 'text-[#B3261E]' : ''}`}>{g.unknown && !g.gain ? '?' : dh(g.gain)}</b></p>
            <div className="mt-1 h-3"><div className="h-3 rounded-r-[4px] bg-[#0D47A1]" style={{ width: `${Math.max(0, g.gain) / top * 100}%` }} /></div>
            <p className="mt-1 text-[15px] font-bold text-[#52617A] tabular-nums">sur {dh(g.sold)} vendus{g.unknown > 0.5 && `, dont ${dh(g.unknown)} sans prix d'achat`}</p>
          </li>
        ))}</ul>
        {groups.length > FEW && !all && <button onClick={() => setAll(true)} className="press mt-3 w-full min-h-12 text-[16px] font-black text-[#0D47A1]">Voir les {groups.length}</button>}
      </div>
    </section>
  );
}

function Rows({ list, render, noun }) {
  const [n, setN] = useState(FEW);
  return (
    <ul className={`${card} overflow-hidden`}>
      {list.slice(0, n).map(x => { const [note, value, unit] = render(x); const p = x.product; return (
        <li key={p.id} className="border-t first:border-t-0 border-[#E4EAF4]"><Link to={`/admin/produits/${p.id}`} className="press pl-3 pr-4 py-2.5 flex items-center gap-3">
          <Thumb src={p.mainImage} className="w-12 h-12" />
          <span className="flex-1 min-w-0 text-[17px] font-extrabold leading-tight"><bdi>{p.name}</bdi><span className="block mt-0.5 text-[15px] font-bold text-[#52617A]">{note}</span></span>
          <span className="shrink-0 text-right whitespace-nowrap"><b className="block text-[19px] font-black leading-tight tabular-nums">{value}</b><span className="text-[14px] font-bold text-[#52617A]">{unit}</span></span>
        </Link></li>
      ); })}
      {list.length > n && <li className="border-t border-[#E4EAF4]"><button onClick={() => setN(n === FEW ? 50 : n + 50)} className="press w-full min-h-[52px] text-[16px] font-black text-[#0D47A1]">{n === FEW ? `Voir les ${list.length} ${noun}` : 'Voir la suite'}</button></li>}
    </ul>
  );
}

function Sleeps({ stats, costOf, now }) {
  const { products } = useProducts();
  const { list, total, known } = useMemo(() => sleeping(products, stats.days, costOf, stats.from, now), [products, stats.days, stats.from, costOf, now]);
  const unpriced = list.filter(x => x.noCost).length;
  const later = new Date(stats.from.getFullYear(), stats.from.getMonth() + 6, stats.from.getDate());
  const ago = id => { if (!id) return 'jamais vendu'; const n = Math.round((now - dateOf(id)) / 2629800000); return `vendu il y a ${n} mois`; };
  const note = list.length ? `${dh(total)} bloqués dans ${list.length} produit${s(list.length)}${unpriced ? `, dont ${unpriced} sans prix d'achat` : ''}` : known.other ? 'Fournitures : 6 mois sans vente. Manuels : rien depuis la rentrée.' : '';
  return (
    <section className="min-w-0"><Title note={note}>Ce qui dort en rayon</Title>
      {list.length > 0 ? <Rows list={list} noun="produits" render={x => [`${x.stock} en stock, ${ago(x.last)}`, x.noCost ? '?' : dh(x.value), x.noCost ? "sans prix d'achat" : 'bloqués']} />
        : known.other ? <Empty>Rien ne dort en ce moment.</Empty>
          : <Empty>Il faut 6 mois de ventes pour le savoir. Cette liste commence le {day(later)}.</Empty>}
      {list.length > 0 && !known.manuel && <p className="mt-2.5 px-1 text-[15px] font-bold text-[#52617A]">Les manuels s'ajoutent après votre première rentrée avec l'application.</p>}
    </section>
  );
}

function Plan({ stats, now }) {
  const { products } = useProducts();
  const { confirmed } = useOrderNotifications();
  const [season] = useState(currentSchoolYear);
  const { bags } = useBags(season);
  // Those still waiting count too, when they asked during that rentrée.
  const plan = useMemo(() => {
    const base = toPlan(products, stats.days, new Map(), stats.from, now);
    if (!base.known) return base;
    const still = new Map();
    [...bags.filter(b => b.status === 'open'), ...confirmed].filter(b => { const t = b.createdAt?.seconds * 1000; return t >= base.from && t < base.to; })
      .forEach(b => b.lines.forEach(l => { const n = missingOf(l); if (n && l.productId) still.set(l.productId, (still.get(l.productId) || 0) + n); }));
    return toPlan(products, stats.days, still, stats.from, now);
  }, [products, stats.days, stats.from, bags, confirmed, now]);
  const next = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);
  return (
    <section className="min-w-0"><Title note={plan.known ? `Ce qui a manqué de juillet à septembre ${plan.year}` : ''}>À prévoir pour la rentrée</Title>
      {!plan.known ? <Empty>Cette liste se remplit pendant votre première rentrée, de juillet à septembre {next}. Elle dira ce qui a manqué, et combien commander en plus l'année d'après.</Empty>
        : !plan.list.length ? <Empty>Rien n'a manqué.</Empty>
          : <Rows list={plan.list} noun="articles" render={x => [[x.out > 0 && `Épuisé ${x.out} jour${s(x.out)}`, x.waited > 0 && `${x.waited} attendu${s(x.waited)} par des clients`, `${x.sold} vendu${s(x.sold)}`].filter(Boolean).join(', '), x.more ? `+ ${x.more}` : '?', x.more ? 'à prévoir' : 'à décider']} />}
    </section>
  );
}

export default function Analytics() {
  const stats = useStats();
  const { loading } = useProducts();
  const costOf = useCostOf();
  const [now] = useState(() => new Date());
  const [kind, setKind] = useState('month');
  const [back, setBack] = useState(0);
  const [bar, setBar] = useState(null);
  const ready = stats.ready && !loading;
  const chosen = useMemo(() => {
    if (!ready) return null;
    const { bars } = periodOf(kind, back, now);
    return bar == null ? sumDays(stats.days, bars[0].from, bars.at(-1).to) : sumDays(stats.days, bars[bar].from, bars[bar].to);
  }, [ready, stats.days, kind, back, bar, now]);
  const totals = chosen && rank(chosen.p, () => '', costOf);
  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <div className="max-w-[1320px] mx-auto lg:p-6 flex flex-col lg:gap-5">
        <h1 className="bg-[#0D47A1] text-white lg:bg-transparent lg:text-[#14213D] px-[18px] lg:px-0 pt-5 lg:pt-0 text-[27px] lg:text-[32px] font-black tracking-tight leading-none">Analyses<Dot /></h1>
        {stats.failed && <p role="alert" className="px-[18px] lg:px-0 py-3 text-[16px] font-extrabold text-[#B3261E]">Certains chiffres ne se chargent pas. Rechargez la page.</p>}
        {stats.left > 0 && <p role="status" className="mx-3.5 lg:mx-0 my-3 lg:my-0 px-4 py-3 rounded-xl bg-[#FFF1C2] text-[16px] font-extrabold">Calcul des anciens jours, encore {stats.left}. Une seule fois, gardez la page ouverte.</p>}
        {!ready ? !stats.failed && <p className="py-16 text-center text-[17px] font-bold text-[#52617A]"><Loading /></p> : <>
          <Period {...{ stats, kind, back, bar, setKind, setBack, setBar, now, chosen }} gain={totals.gain} unknown={totals.unknown} />
          <div className="px-3.5 lg:px-0 py-5 lg:py-1 grid lg:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-8 items-start"><Earns chosen={chosen} costOf={costOf} /><Sleeps stats={stats} costOf={costOf} now={now} /><Plan stats={stats} now={now} /></div>
        </>}
      </div>
    </div>
  );
}
