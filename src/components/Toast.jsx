import { useState, createContext, useContext, useCallback, useRef } from 'react';

const ToastContext = createContext();
const DISPLAY_MS = 2800;
const ANIM_MS = 200;

export function useToast() { return useContext(ToastContext); }

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const displayTimerRef = useRef(null);
  const leaveTimerRef = useRef(null);

  const show = useCallback((message, type = 'success', action = null) => { // action: { label, run }, stays longer
    clearTimeout(displayTimerRef.current);
    clearTimeout(leaveTimerRef.current);
    setLeaving(false);
    setToast({ message, type, action });
    displayTimerRef.current = setTimeout(() => {
      setLeaving(true);
      leaveTimerRef.current = setTimeout(() => setToast(null), ANIM_MS);
    }, action ? 8000 : DISPLAY_MS);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className={`fixed top-4 inset-x-4 mx-auto w-fit max-w-[92vw] z-[95] px-5 py-3 rounded-xl text-[16px] font-extrabold text-center text-white shadow-lg ${leaving ? 'animate-slideOut' : 'animate-slideUp'}
          ${toast.type === 'success' ? 'bg-[#1B6B3A]' : ''}
          ${toast.type === 'error' ? 'bg-[#B3261E]' : ''}
          ${toast.type === 'info' ? 'bg-[#14213D]' : ''}
        `}>
          {toast.message}
          {toast.action && <button onClick={() => { clearTimeout(displayTimerRef.current); setToast(null); toast.action.run(); }} className="press ml-3 -my-1 min-h-11 px-4 rounded-lg bg-white text-[#14213D] text-[16px] font-black">{toast.action.label}</button>}
        </div>
      )}
      <style>{`
        @keyframes slideUp {
          from { transform: translateY(-16px); opacity: 0; }
          to { transform: translate(0, 0); opacity: 1; }
        }
        @keyframes slideOut {
          from { transform: translate(0, 0); opacity: 1; }
          to { transform: translateY(-16px); opacity: 0; }
        }
        .animate-slideUp { animation: slideUp 0.2s ease-out; }
        .animate-slideOut { animation: slideOut 0.2s ease-in forwards; }
      `}</style>
    </ToastContext.Provider>
  );
}
