export const WHATSAPP_NUMBER = '212706447525';

export const STORE_ADDRESS = 'Magaz N°1, N°40, Quartier Industriel Syba, Marrakech';
export const STORE_MAP_URL = 'https://maps.app.goo.gl/SHTiuNtk8TmxqNtu5';
export const STORE_HOURS = 'Lundi au samedi, 9h à 19h';

export function buildWhatsAppLink(message = '') {
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${WHATSAPP_NUMBER}${text}`;
}
