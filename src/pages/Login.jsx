import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const WHY = {
  'auth/invalid-credential': 'Email ou mot de passe incorrect.',
  'auth/too-many-requests': 'Trop d\'essais. Attendez quelques minutes.',
  'auth/network-request-failed': 'Pas d\'internet. Vérifiez la connexion.',
};
const field = 'w-full h-14 px-4 rounded-2xl border-2 border-[#C9D5E8] bg-white text-[18px] font-bold text-[#14213D] outline-none focus:border-[#0D47A1]';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user && !busy) return <Navigate to="/admin" replace />;

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try { await login(email.trim(), password); navigate('/admin'); } catch (err) {
      setError(WHY[err.code] || 'Connexion impossible. Réessayez.');
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#0D47A1] text-[#14213D] flex flex-col lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="px-7 pt-14 pb-10 lg:p-16 lg:flex lg:flex-col lg:justify-center text-white">
        <p className="text-[52px] sm:text-[64px] lg:text-[104px] font-black leading-none tracking-tight">younasser<span className="text-[#FFC107]">.</span></p>
        <p className="mt-3 lg:mt-6 text-[18px] lg:text-[26px] font-bold text-[#DCE8FA]">Tout pour l'école et le bureau</p>
      </div>
      <main className="flex-1 bg-white rounded-t-[32px] lg:rounded-none px-7 py-9 lg:p-16 flex flex-col lg:justify-center">
        <form onSubmit={submit} className="w-full max-w-[420px] mx-auto lg:mx-0 flex flex-col gap-5">
          <h1 className="text-[34px] lg:text-[44px] font-black leading-none tracking-tight">Bonjour<span aria-hidden="true" className="text-[#FFC107]">.</span></h1>
          <label className="text-[16px] font-extrabold">Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required autoFocus className={`${field} mt-2`} /></label>
          <label className="text-[16px] font-extrabold">Mot de passe
            <span className="relative block mt-2">
              <input type={shown ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required className={`${field} pr-14`} />
              <button type="button" onClick={() => setShown(s => !s)} aria-label={shown ? 'Cacher le mot de passe' : 'Voir le mot de passe'} className="absolute right-1.5 top-1.5 w-11 h-11 grid place-items-center text-[#52617A]">{shown ? <EyeOff size={23} /> : <Eye size={23} />}</button>
            </span>
          </label>
          {error && <p role="alert" className="bg-[#FBE3E1] text-[#8C1D18] rounded-xl px-4 py-3 text-[16px] font-extrabold">{error}</p>}
          <button disabled={busy} className="press h-[60px] rounded-2xl bg-[#FFC107] text-[19px] font-black disabled:opacity-60">{busy ? 'Un instant...' : 'Se connecter'}</button>
        </form>
      </main>
    </div>
  );
}
