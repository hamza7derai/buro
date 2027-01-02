// Installing the site as an app. Chrome says when it can be done (kept here, it
// comes before the page is drawn); an iPhone only has its "Partager" menu.
let event = null;
const listeners = new Set();
const tell = e => { event = e; listeners.forEach(f => f()); };

export function watchInstall() {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); tell(e); });
  window.addEventListener('appinstalled', () => tell(null));
}
export const subscribe = f => { listeners.add(f); return () => listeners.delete(f); };

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// 'button', 'iphone' (steps to show), or '' : installed already, or not possible.
export const installWay = () => (standalone() ? '' : event ? 'button' : isIphone() ? 'iphone' : '');

export async function install() {
  const e = event;
  if (!e) return;
  e.prompt();
  await e.userChoice.catch(() => null);
  tell(null); // it works once; Chrome sends another one if the answer was no
}

// The shop and /admin are two apps: an offer made for one is not good for the other.
let app = null;
export function chooseApp(path) {
  const next = /^\/admin(\/|$)/.test(path);
  if (app !== null && app !== next) tell(null);
  app = next;
  window.chooseApp?.(path);
}
