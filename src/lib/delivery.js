// Prices kept in /settings/delivery, changed in Commandes. `cities`: the delivery
// company for the rest of Morocco is on. The client pays the whole price.
export const DELIVERY = { home: 15, cities: false, city: 35, far: 45 };
export const HOME_CITY = 'Marrakech';
export const CITIES = ['Agadir', 'Casablanca', 'El Jadida', 'Essaouira', 'Fès', 'Kénitra', 'Meknès', 'Mohammedia', 'Rabat', 'Safi', 'Salé', 'Tanger', 'Témara', 'Tétouan'];
export const OTHER = 'Autre ville';

export function deliveryFee(prices, method, city) {
  if (method === 'pickup') return 0;
  if (city === HOME_CITY) return prices.home;
  return CITIES.includes(city) ? prices.city : prices.far;
}

// 06 12 34 56 78, +212 6 12..., 00212612... → 0612345678. Empty when it is wrong.
export function cleanPhone(text) {
  const n = String(text || '').replace(/\D/g, '').replace(/^(00)?212/, '0').replace(/^00/, '0');
  return /^0[5-8]\d{8}$/.test(n) ? n : '';
}
