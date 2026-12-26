// No client account: a phone remembers the orders it made, and who to deliver to.
const ORDERS = 'younasser_orders';
const ME = 'younasser_me';
const read = (key, none) => { try { return JSON.parse(localStorage.getItem(key)) || none; } catch { return none; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } };

export const myOrders = () => read(ORDERS, []);
export const rememberOrder = id => write(ORDERS, [id, ...myOrders().filter(x => x !== id)].slice(0, 30));
export const forgetOrder = id => write(ORDERS, myOrders().filter(x => x !== id));

const EMPTY = { name: '', phone: '', city: '', town: '', address: '', gps: null };
export const saveMe = me => write(ME, me);
export function whoAmI() {
  const me = read(ME, null);
  if (me) return { ...EMPTY, ...me };
  const old = read('younasser_checkout_info', {}); // before December 2026
  return { ...EMPTY, name: old.name || '', phone: old.phone || '', address: old.addressNote || '', gps: old.gpsCoords || null };
}
