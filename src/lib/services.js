// Photocopies, prints, plastification: sold at the caisse, never in stock.
// /services/{srv_...} = { name, code, tiers: [{ from, price }], active, order }.
// What one costs is with the buy prices: /productCosts/{same id}.

export const isServiceId = id => String(id).startsWith('srv_');

export const sortTiers = tiers => [...(tiers || [])].filter(t => t.from > 0).sort((a, b) => a.from - b.from);

// The price of one, for this quantity.
export function tierPrice(tiers, qty) {
  const list = sortTiers(tiers);
  return (list.filter(t => qty >= t.from).at(-1) || list[0])?.price || 0;
}

// 90 copies can cost more than 100: what to tell the client, or null.
export function betterDeal(tiers, qty) {
  const now = tierPrice(tiers, qty) * qty;
  return sortTiers(tiers).filter(t => t.from > qty).map(t => ({ qty: t.from, total: Math.round(t.from * t.price * 100) / 100 })).find(d => d.total < now - 0.001) || null;
}

const flat = s => String(s ?? '').trim().toLowerCase();
export const findService = (services, code) => services.find(s => s.active !== false && s.code && flat(s.code) === flat(code)) || null;
