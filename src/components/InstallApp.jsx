import { useState, useSyncExternalStore } from 'react';
import { Share, Smartphone, SquarePlus } from 'lucide-react';
import { install, installWay, subscribe } from '../lib/install';
import Sheet from './caisse/Sheet';

// The button that installs the app. Nothing when it is installed already.
export default function InstallApp({ className, children, icon = true }) {
  const way = useSyncExternalStore(subscribe, installWay);
  const [steps, setSteps] = useState(false);
  if (!way) return null;
  return (
    <>
      <button type="button" onClick={() => (way === 'iphone' ? setSteps(true) : install())} className={className}>{icon && <Smartphone size={22} aria-hidden="true" className="shrink-0" />}{children}</button>
      {steps && (
        <Sheet title="Sur votre iPhone" onClose={() => setSteps(false)}>
          <ol className="flex flex-col gap-3 text-[17px] font-bold leading-snug">
            <li className="bg-[#F3F6FB] rounded-2xl p-4 flex items-center gap-4"><Share size={28} className="shrink-0 text-[#0D47A1]" /><span>1. Touchez <b className="font-black">Partager</b>, dans la barre de Safari</span></li>
            <li className="bg-[#F3F6FB] rounded-2xl p-4 flex items-center gap-4"><SquarePlus size={28} className="shrink-0 text-[#0D47A1]" /><span>2. Choisissez <b className="font-black">Sur l'écran d'accueil</b>, puis <b className="font-black">Ajouter</b></span></li>
          </ol>
        </Sheet>
      )}
    </>
  );
}
