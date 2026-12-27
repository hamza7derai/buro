import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Camera, MessageCircle } from 'lucide-react';
import { usePage } from '../../hooks/usePage';
import Dot from '../../components/Dot';
import { field, label, lineBtn, out, primary } from '../../components/store/ui';
import { buildWhatsAppLink } from '../../lib/contact';
import { askRoman, LANGS } from '../../lib/romans';

const STEPS = ['Vous nous donnez le titre', 'On vous dit le prix et le délai', 'Vous dites oui, on le commande', 'On vous appelle quand il arrive'];

export default function RomanAsk() {
  usePage('Demander un roman');
  const [params] = useSearchParams();
  const [title, setTitle] = useState(params.get('titre') || '');
  const [author, setAuthor] = useState('');
  const [lang, setLang] = useState('');
  return (
    <div className="px-4 lg:px-0 pt-5 lg:pt-10 pb-6 grid lg:grid-cols-2 gap-8 lg:gap-16 items-start max-w-[1000px] mx-auto">
      <div className="flex flex-col gap-4">
        <div><h1 className="text-[31px] lg:text-[44px] font-black leading-[1.08] tracking-tight">On le cherche pour vous<Dot /></h1><p className="mt-2 text-[17px] font-semibold leading-snug text-txt-2">On vous répond sur WhatsApp avec le prix et le délai. Vous décidez après.</p></div>
        <label className={label}>Titre du roman<input dir="auto" value={title} onChange={e => setTitle(e.target.value)} placeholder="Écrivez ce que vous savez" className={field} /></label>
        <label className={label}>Auteur, si vous le connaissez<input dir="auto" value={author} onChange={e => setAuthor(e.target.value)} className={field} /></label>
        <div role="group" aria-label="Langue"><p className="text-[16px] font-bold">Langue</p><div className="mt-2 flex flex-wrap gap-2">{LANGS.map(([k, name]) => <button key={k} onClick={() => setLang(lang === k ? '' : k)} aria-pressed={lang === k} aria-label={k} className={`press min-h-12 px-4 rounded-2xl border-2 text-[16px] font-extrabold ${lang === k ? 'border-blue bg-[#0D47A1] text-white' : 'border-[#C9D5E8]'}`}>{name}</button>)}</div></div>
        {title.trim() || author.trim()
          ? <a href={buildWhatsAppLink(askRoman({ title: title.trim(), author: author.trim(), lang }))} {...out} className={`${primary} mt-1`}><MessageCircle size={22} strokeWidth={2.6} /> Demander sur WhatsApp</a>
          : <button disabled className={`${primary} mt-1`}><MessageCircle size={22} strokeWidth={2.6} /> Demander sur WhatsApp</button>}
        <a href={buildWhatsAppLink('Bonjour, je cherche ce roman. Voici une photo de la couverture :')} {...out} className={lineBtn}><Camera size={22} strokeWidth={2.4} /> J'ai une photo de la couverture</a>
      </div>
      <section className="bg-surface-2 rounded-[20px] p-5"><h2 className="text-[22px] font-black">Comment ça marche</h2><ol className="mt-2">{STEPS.map((s, i) => <li key={s} className="py-2 flex items-center gap-3 text-[17px] font-bold"><span className="w-9 h-9 shrink-0 rounded-full bg-[#FFC107] grid place-items-center font-black">{i + 1}</span>{s}</li>)}</ol></section>
    </div>
  );
}
