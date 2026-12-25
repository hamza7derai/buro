import { useEffect, useRef, useState } from 'react';
import { ScanLine, X } from 'lucide-react';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39', 'qr_code'];
export const canScan = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

function Scanner({ onCode, onClose }) {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  const [error, setError] = useState('');

  useEffect(() => { onCodeRef.current = onCode; });

  useEffect(() => {
    let stream;
    let timer;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        const detector = new window.BarcodeDetector({ formats: FORMATS });
        const look = async () => {
          if (stopped) return;
          try {
            const [hit] = await detector.detect(video);
            if (hit?.rawValue && !stopped) {
              navigator.vibrate?.(60);
              onCodeRef.current(hit.rawValue);
              return;
            }
          } catch { /* a frame that isn't ready yet */ }
          timer = setTimeout(look, 150);
        };
        look();
      } catch (err) {
        console.error(err);
        setError("La caméra ne s'ouvre pas. Autorisez-la dans le navigateur, ou tapez le code.");
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[90] bg-black flex flex-col" role="dialog" aria-label="Scanner un code">
      <video ref={videoRef} playsInline muted className="flex-1 min-h-0 w-full object-cover" />
      {!error && <div className="pointer-events-none absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-2xl border-4 border-[#FFC107]" />}
      {error && <p className="absolute inset-x-6 top-1/3 text-white text-center text-[17px] font-bold">{error}</p>}
      <button onClick={onClose} className="m-4 h-14 rounded-xl bg-white text-[#14213D] text-[17px] font-extrabold flex items-center justify-center gap-2">
        <X size={20} /> Fermer
      </button>
    </div>
  );
}

// Hidden on browsers that can't read barcodes (iPhone): the field still works.
export default function ScanButton({ onCode }) {
  const [open, setOpen] = useState(false);
  if (!canScan) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Scanner avec la caméra" className="press w-11 h-11 shrink-0 rounded-[9px] bg-[#FFC107] text-[#14213D] grid place-items-center">
        <ScanLine size={24} />
      </button>
      {open && <Scanner onCode={c => { setOpen(false); onCode(c); }} onClose={() => setOpen(false)} />}
    </>
  );
}
