import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, ChevronRight, Search } from 'lucide-react';
import { usePacks } from '../../hooks/usePacks';
import { usePage } from '../../hooks/usePage';
import { useSchools } from '../../hooks/useSchools';
import { h1, h2, out } from '../../components/store/ui';
import { Skeleton } from '../../components/Skeleton';
import { flat } from '../../lib/codes';
import { buildWhatsAppLink } from '../../lib/contact';
import { formatPrice } from '../../lib/pricing';
import { discountOf, gradeOrder, shortGrade } from '../../lib/schoolLists';
import Dot from '../../components/Dot';

const linkOf = p => `/packs/${p.slug || p.id}`;

// The school, then the class. /packs/ecole/:schoolId opens one school.
export default function Packs() {
  usePage('Votre liste scolaire');
  const { schoolId } = useParams();
  const { packs, loading } = usePacks();
  const { schools, loading: loadingSchools } = useSchools();
  const [opened, setOpened] = useState(schoolId || null); // null: the only school opens by itself
  const [q, setQ] = useState('');

  const live = useMemo(() => packs.filter(p => p.status !== 'draft'), [packs]);
  // A school shows once it has a list to open.
  const ready = useMemo(() => schools.map(s => ({ ...s, lists: live.filter(p => p.schoolId === s.id).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade)) })).filter(s => s.lists.length).sort((a, b) => a.name.localeCompare(b.name)), [schools, live]);
  const shown = ready.filter(s => flat(`${s.name} ${s.district || ''}`).includes(flat(q).trim()));
  const general = live.filter(p => !p.schoolId).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade));
  const current = opened ?? (shown.length === 1 ? shown[0].id : '');

  return (
    <div className="px-4 lg:px-0 pt-5 lg:pt-8 flex flex-col gap-7">
      <h1 className={h1}>Votre liste scolaire<Dot /></h1>
      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-7 lg:gap-12 items-start">
        <section className="flex flex-col gap-2.5">
          <h2 className="mb-1 text-[22px] lg:text-[26px] font-black leading-tight">Quelle est votre école ?</h2>
          {ready.length > 5 && <label className="mb-1 h-[52px] px-4 rounded-[14px] border-2 border-[#C9D5E8] focus-within:border-blue flex items-center gap-2.5"><Search size={22} className="text-blue shrink-0" /><input type="search" value={q} onChange={e => { setQ(e.target.value); setOpened(null); }} placeholder="Nom de l'école" aria-label="Nom de l'école" autoComplete="off" className="flex-1 min-w-0 bg-transparent text-[17px] font-semibold placeholder:text-txt-2" style={{ outline: 'none' }} /></label>}
          {(loading || loadingSchools) && [1, 2, 3].map(i => <Skeleton key={i} className="h-[74px] !rounded-[20px]" />)}
          {shown.map(s => {
            const open = s.id === current;
            return (
              <div key={s.id} className={`rounded-[20px] border-2 ${open ? 'bg-blue-light border-[#EAF2FD]' : 'border-[#C9D5E8]'}`}>
                <button aria-expanded={open} onClick={() => setOpened(open ? '' : s.id)} className="w-full min-h-[72px] px-4 py-2.5 flex items-center gap-3 text-left">
                  {s.photo && <img src={s.photo} alt="" loading="lazy" className="w-14 h-14 shrink-0 rounded-[14px] object-contain bg-white" />}
                  <span className="flex-1 min-w-0"><span className="block text-[19px] font-black leading-tight"><bdi>{s.name}</bdi></span><span className="block text-[15px] font-semibold text-txt-2"><bdi>{[s.district, `${s.lists.length} liste${s.lists.length > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</bdi></span></span>
                  <ChevronRight size={24} strokeWidth={2.6} className={`shrink-0 text-blue transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                {open && <div className="px-3.5 pb-4 pt-1.5 grid grid-cols-3 gap-x-2 gap-y-3">{s.lists.map(p => <Link key={p.id} to={linkOf(p)} className="press relative min-h-[66px] px-1 py-1.5 rounded-2xl bg-[#FFC107] flex flex-col items-center justify-center text-center"><span className="text-[18px] font-black leading-tight">{shortGrade(p.grade) || p.name}</span>{p.packPrice > 0 && <span className="text-[14px] font-bold whitespace-nowrap">{formatPrice(p.packPrice)}</span>}{discountOf(p) > 0 && <span className="absolute -top-2 -right-1 px-2 rounded-full bg-[#B3261E] text-white text-[14px] font-black">-{String(discountOf(p)).replace(".", ",")} %</span>}</Link>)}</div>}
              </div>
            );
          })}
          {!loading && !loadingSchools && !shown.length && <p className="py-3 text-[17px] font-bold text-txt-2">{q ? 'Aucune école avec ce nom.' : 'Les listes des écoles arrivent bientôt.'}</p>}
        </section>
        <div className="flex flex-col gap-7">
          <section className="relative overflow-hidden min-h-[196px] rounded-[20px] bg-[#FFC107] px-[18px] py-5 flex flex-col items-start justify-between gap-4">
            <img src={`${import.meta.env.BASE_URL}images/liste.webp`} alt="" className="absolute -right-3.5 -bottom-2.5 w-[150px] h-[150px] object-contain" />
            <div className="relative"><h2 className="text-[22px] font-black leading-tight">Votre école n'est pas là ?</h2><p className="mt-1.5 w-[205px] text-[16px] font-bold leading-snug">Envoyez la photo de votre liste. On vous répond avec le prix.</p></div>
            <a href={buildWhatsAppLink("Bonjour, voici la liste de l'école de mon enfant. Pouvez-vous me donner le prix ?")} {...out} className="press relative min-h-12 px-4 rounded-2xl bg-[#14213D] text-white text-[16px] font-extrabold flex items-center gap-2.5"><Camera size={22} /> Envoyer ma liste</a>
          </section>
          {general.length > 0 && <section><h2 className={`${h2} mb-1.5`}>Fournitures sans liste d'école</h2>{general.map(p => <Link key={p.id} to={linkOf(p)} className="min-h-16 py-2 border-t border-bord flex items-center gap-3"><span className="flex-1 min-w-0 text-[17px] font-extrabold leading-snug"><bdi>{p.name}</bdi></span>{p.packPrice > 0 && <span className="text-[18px] font-black whitespace-nowrap">{formatPrice(p.packPrice)}</span>}<ChevronRight size={20} className="shrink-0 text-blue" /></Link>)}</section>}
        </div>
      </div>
    </div>
  );
}
