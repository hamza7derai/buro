import { useDelivery } from '../hooks/useDelivery';
import { Clock, Mail, MapPin, Phone, Truck } from 'lucide-react';
import Hours from './store/Hours';
import { STORE_ADDRESS, STORE_MAP_URL, buildWhatsAppLink } from '../lib/contact';

function InstagramIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.16c3.2 0 3.58.01 4.85.07 3.25.15 4.77 1.69 4.92 4.92.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.15 3.23-1.66 4.77-4.92 4.92-1.27.06-1.64.07-4.85.07s-3.58-.01-4.85-.07c-3.26-.15-4.77-1.7-4.92-4.92-.06-1.27-.07-1.65-.07-4.85s.01-3.58.07-4.85c.15-3.23 1.66-4.77 4.92-4.92 1.27-.06 1.65-.07 4.85-.07zM12 0C8.74 0 8.33.01 7.05.07 2.7.27.27 2.7.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.2 4.35 2.63 6.78 6.98 6.98 1.28.06 1.69.07 4.95.07s3.67-.01 4.95-.07c4.35-.2 6.78-2.63 6.98-6.98.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.2-4.35-2.63-6.78-6.98-6.98C15.67.01 15.26 0 12 0zm0 5.84A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84zM12 16a4 4 0 1 1 4-4 4 4 0 0 1-4 4zm6.4-11.84a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44z" />
    </svg>
  );
}

function TikTokIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.6 5.82s.51.5 0 0A4.278 4.278 0 0 1 15.54 3h-3.09v12.4a2.592 2.592 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" />
    </svg>
  );
}

function FacebookIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22 12a10 10 0 1 0-11.56 9.87v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.88h-2.34v6.99A10 10 0 0 0 22 12z" />
    </svg>
  );
}

const out = { target: '_blank', rel: 'noopener noreferrer' };
const SOCIAL = [
  ['Instagram', 'https://instagram.com/younasser.ma', InstagramIcon],
  ['TikTok', 'https://tiktok.com/@younasser.ma', TikTokIcon],
  ['Facebook', 'https://www.facebook.com/younasser.ma', FacebookIcon],
];
const line = 'flex items-start gap-2.5 min-h-8 text-[16px] font-semibold leading-snug';
const button = 'press flex-1 lg:flex-none h-[50px] px-6 rounded-[13px] flex items-center justify-center text-[16px] font-extrabold whitespace-nowrap';

export default function StoreFooter() {
  const { cities } = useDelivery();
  return (
    <footer className="bg-surface-2 mt-10 pb-[84px] lg:pb-0">
      <div className="max-w-[1248px] mx-auto px-5 lg:px-6 py-8 lg:py-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-7">
        <div>
          <div className="text-[27px] font-black text-blue tracking-tight leading-none">younasser<span className="text-[#FFC107]">.</span></div>
          <p className="mt-1.5 text-[15px] font-semibold text-txt-2">Tout pour l'école et le bureau</p>
          <div className="flex -ml-2.5 mt-1.5">{SOCIAL.map(([name, href, Icon]) => <a key={name} href={href} {...out} aria-label={name} className="w-11 h-11 grid place-items-center text-txt-2 hover:text-blue"><Icon size={22} /></a>)}</div>
        </div>
        <div className="flex flex-col gap-1.5 text-txt-2">
          <span className={line}><MapPin size={20} className="shrink-0 text-blue" /> {STORE_ADDRESS}</span>
          <span className={line}><Clock size={20} className="shrink-0 text-blue" /> <Hours /></span>
          <span className={line}><Truck size={20} className="shrink-0 text-blue" /> Livraison {cities ? 'partout au Maroc' : 'à Marrakech'}, paiement à la livraison</span>
          <a href="tel:+212706447525" className={line}><Phone size={20} className="shrink-0 text-blue" /> 07 06 44 75 25</a>
          <a href="mailto:contact@younasser.ma" className={line}><Mail size={20} className="shrink-0 text-blue" /> contact@younasser.ma</a>
        </div>
        <div className="flex gap-2.5">
          <a href={buildWhatsAppLink('Bonjour, j\'ai une question.')} {...out} className={`${button} bg-blue text-white`}>WhatsApp</a>
          <a href={STORE_MAP_URL} {...out} className={`${button} border-2 border-blue text-blue`}>Itinéraire</a>
        </div>
      </div>
      <p className="border-t border-bord px-5 py-4 text-center text-[13px] font-semibold text-txt-2">© {new Date().getFullYear()} Librairie Younasser SARL</p>
    </footer>
  );
}
