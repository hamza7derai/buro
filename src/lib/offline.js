// Registers the offline helper and gives it the list of the app's files.
export async function keepAppOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    const manifest = await fetch('/app-files.json', { cache: 'no-cache' }).then(r => r.json());
    const urls = ['/', ...manifest].map(p => new URL(p, window.location.origin).href);
    reg.active?.postMessage({ type: 'keep', urls });
  } catch (err) {
    console.error('Offline mode unavailable:', err);
  }
}
