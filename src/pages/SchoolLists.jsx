import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, Pencil, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePacks } from '../hooks/usePacks';
import { useSchools } from '../hooks/useSchools';
import AddList from '../components/lists/AddList';
import SchoolSheet from '../components/lists/SchoolSheet';
import { NotFoundDrawing } from '../components/Drawings';
import { flat } from '../lib/codes';
import { discountOf, gradeOrder, shortGrade } from '../lib/schoolLists';

export default function SchoolLists() {
  const { isAdmin } = useAuth();
  const { schools, loading } = useSchools();
  const { packs, loading: loadingPacks } = usePacks();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(null); // {} or { school }
  const [editing, setEditing] = useState(null); // a school with its lists

  const words = flat(q).split(/\s+/).filter(Boolean);
  const shown = schools
    .map(s => ({ ...s, lists: packs.filter(p => p.schoolId === s.id).sort((a, b) => String(b.year || '').localeCompare(String(a.year || '')) || gradeOrder(a.grade) - gradeOrder(b.grade)) }))
    .concat({ id: 'none', name: 'Sans école', lists: packs.filter(p => !schools.some(s => s.id === p.schoolId)) })
    .filter(s => (s.id !== 'none' || s.lists.length) && words.every(w => flat(s.name).includes(w)));

  return (
    <div className="h-full overflow-y-auto bg-[#F3F6FB] text-[#14213D]">
      <header className="bg-[#0D47A1] text-white px-5 pt-6 pb-5 md:px-8">
        <div className="max-w-[860px] mx-auto flex flex-col gap-4">
          <h1 className="text-[28px] font-black leading-none tracking-tight">Listes des écoles<span className="text-[#FFC107]">.</span></h1>
          <div className="flex gap-2.5">
            <label className="flex-1 min-w-0 flex items-center gap-2.5 bg-white rounded-xl px-3.5 h-14">
              <Search size={22} className="text-[#0D47A1] shrink-0" aria-hidden="true" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une école" aria-label="Chercher une école" className="flex-1 min-w-0 h-11 bg-transparent outline-none text-[18px] font-bold text-[#14213D] placeholder:text-[#52617A] placeholder:font-semibold" />
            </label>
            {isAdmin && <button onClick={() => setAdding({})} aria-label="Ajouter une liste" className="press h-14 px-4 rounded-xl bg-[#FFC107] text-[#14213D] font-extrabold text-[16px] flex items-center gap-2 shrink-0"><FilePlus2 size={22} /><span className="hidden sm:inline">Ajouter</span></button>}
          </div>
        </div>
      </header>
      <main className="max-w-[860px] md:max-w-[924px] mx-auto px-3.5 md:px-8 py-3.5 flex flex-col gap-2.5">
        {(loading || loadingPacks) && <p className="py-10 text-center text-[16px] font-bold text-[#52617A]">Chargement des listes...</p>}
        {!loading && !loadingPacks && !shown.length && (
          <div className="py-12 flex flex-col items-center gap-3.5 text-center"><NotFoundDrawing /><div className="text-[19px] font-extrabold">{q ? 'Aucune école trouvée' : "Pas encore d'école"}</div></div>
        )}
        {!loading && !loadingPacks && shown.map(s => (
          <section key={s.id} className="bg-white rounded-2xl p-4">
            <div className="flex items-center gap-3">
              {s.photo && <img src={s.photo} alt="" className="w-14 h-14 shrink-0 rounded-xl object-contain bg-white" />}
              <h2 className="flex-1 min-w-0 text-[18px] font-extrabold leading-tight"><bdi>{s.name}</bdi></h2>
              {isAdmin && s.id !== 'none' && <button onClick={() => setEditing(s)} aria-label={`Photo, nom et remise de ${s.name}`} title="Photo, nom et remise" className="press w-11 h-11 shrink-0 rounded-xl bg-[#EAF0FA] text-[#0D47A1] grid place-items-center"><Pencil size={19} /></button>}
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {s.lists.map(p => (
                <Link key={p.id} to={`/admin/listes/${p.id}`} className={`press min-w-[76px] min-h-12 px-3 py-1.5 rounded-xl flex flex-col items-center justify-center font-extrabold text-[16px] ${p.listImage ? 'bg-[#0D47A1] text-white' : 'bg-[#EAF0FA] text-[#0D47A1]'}`}>
                  {shortGrade(p.grade) || p.name}
                  {!p.listImage ? <span className="text-[12px] font-bold">sans feuille</span> : p.status === 'draft' && <span className="text-[12px] font-bold text-[#FFC107]">à finir</span>}
                  {discountOf(p) > 0 && <span className={`text-[13px] font-extrabold ${p.listImage ? 'text-[#FFC107]' : 'text-[#B3261E]'}`}>-{String(discountOf(p)).replace('.', ',')} %</span>}
                </Link>
              ))}
              {isAdmin && s.id !== 'none' && <button onClick={() => setAdding({ school: s })} className="press min-h-12 px-3 rounded-xl border border-dashed border-[#0D47A1] text-[#0D47A1] text-[15px] font-extrabold">+ Liste</button>}
            </div>
          </section>
        ))}
      </main>
      {editing && <SchoolSheet school={editing} onClose={() => setEditing(null)} />}
      {adding && <AddList school={adding.school} packs={packs} onClose={() => setAdding(null)} onDone={() => setAdding(null)} />}
    </div>
  );
}
