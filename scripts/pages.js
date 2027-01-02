// After the build: one real page for each product, category, school and list, so
// that Google and the previews of WhatsApp and Facebook read a name, a photo and
// a price (robots don't get past public/404.html). People see the same app.
// Runs at each push and every hour (deploy.yml), for new products and prices.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { HOURS, hoursForGoogle } from '../src/lib/hours.js';
import { createServer, loadEnv } from 'vite';

const SITE = 'https://younasser.ma';
const env = { ...loadEnv('production', process.cwd(), 'VITE_'), ...process.env };
const out = process.env.PAGES_DIR || 'dist';
const api = process.env.FIRESTORE_URL || (env.VITE_FIREBASE_PROJECT_ID && `https://firestore.googleapis.com/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents`);

const value = v => {
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
  if ('integerValue' in v || 'doubleValue' in v) return Number(v.integerValue ?? v.doubleValue);
  return 'nullValue' in v ? null : Object.values(v)[0]; // dates stay as text
};
const fields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, value(v)]));

async function read(name) {
  const list = [];
  let token = '';
  do {
    const res = await fetch(`${api}/${name}?pageSize=300${token && `&pageToken=${encodeURIComponent(token)}`}`, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const page = await res.json();
    list.push(...(page.documents || []).map(d => ({ id: d.name.split('/').pop(), updated: d.updateTime, ...fields(d.fields) })));
    token = page.nextPageToken || '';
  } while (token);
  return list;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const safe = key => /^[\p{L}\p{N}._~-]+$/u.test(key || '');

const base = await readFile(`${out}/index.html`, 'utf8');
if (!/<!--head-->[\s\S]*<!--\/head-->/.test(base)) throw new Error('index.html: <!--head--> is missing');
const map = []; // for sitemap.xml

// `files`: "/packs" is also a folder, so it is written both ways.
async function page(path, { title, text, image, wide, data, updated, folder }) {
  const url = SITE + encodeURI(path);
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(text)}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    '<meta property="og:site_name" content="younasser" />',
    '<meta property="og:locale" content="fr_MA" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(text)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image || `${SITE}/partage.jpg`)}" />`,
    ...(image ? [] : ['<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />']),
    `<meta name="twitter:card" content="${image && !wide ? 'summary' : 'summary_large_image'}" />`,
    ...(data ? [`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n    ');
  const html = base.replace(/<!--head-->[\s\S]*<!--\/head-->/, () => head);
  const files = path === '/' ? ['/index.html'] : [`${path}.html`, ...(folder ? [`${path}/index.html`] : [])];
  for (const f of files) { await mkdir(dirname(out + f), { recursive: true }); await writeFile(out + f, html); }
  map.push(`<url><loc>${esc(url)}</loc>${updated ? `<lastmod>${updated.slice(0, 10)}</lastmod>` : ''}</url>`);
}

// The hours of /admin/horaires; those of the code when they can't be read.
async function openHours() {
  try {
    const res = await fetch(`${api}/settings/hours`, { signal: AbortSignal.timeout(30_000) });
    return res.ok ? { ...HOURS, ...fields((await res.json()).fields) } : HOURS;
  } catch { return HOURS; }
}

const shop = {
  '@type': 'Store', name: 'younasser', legalName: 'Librairie Younasser SARL', url: SITE, logo: `${SITE}/icone-512.png`, image: `${SITE}/partage.jpg`,
  telephone: '+212706447525', email: 'contact@younasser.ma', currenciesAccepted: 'MAD', paymentAccepted: 'Cash',
  address: { '@type': 'PostalAddress', streetAddress: 'Magaz N°1, N°40, Quartier Industriel Syba', addressLocality: 'Marrakech', addressCountry: 'MA' },
  ...hoursForGoogle(await openHours()),
  sameAs: ['https://instagram.com/younasser.ma', 'https://tiktok.com/@younasser.ma', 'https://www.facebook.com/younasser.ma'],
};

async function fixed() {
  await page('/', { title: "younasser, tout pour l'école et le bureau à Marrakech", text: "Manuels, fournitures scolaires, cartables et papeterie. Commandez en ligne : livraison à Marrakech ou retrait au magasin.", data: shop });
  await page('/packs', { title: 'Votre liste scolaire, prête à emporter | younasser', text: "Choisissez l'école et la classe : on prépare toute la liste. Livraison à Marrakech ou retrait au magasin.", folder: true });
  await page('/manuels', { title: 'Manuels scolaires à Marrakech | younasser', text: 'Les manuels par classe et par matière, du primaire au lycée. Livraison à Marrakech ou retrait au magasin.' });
  await page('/coran', { title: 'Coran Warsh et Hafs à Marrakech | younasser', text: 'Du format de poche au très grand format. Livraison à Marrakech ou retrait au magasin. Prix spécial pour les mosquées.', image: `${SITE}/images/coran.jpg`, wide: true });
  await page('/examens', { title: "Livres pour préparer l'examen, 3AC, 1BAC et 2BAC | younasser", text: 'Régional et national : cours résumés, exercices et examens corrigés. Livraison à Marrakech ou retrait au magasin.' });
  await page('/romans', { title: 'Romans à Marrakech, en arabe, français et anglais | younasser', text: "Horreur, romance, crime, séries. On l'a, ou on vous le trouve. Livraison à Marrakech ou retrait au magasin.", folder: true });
  await page('/histoires', { title: 'Histoires pour enfants à Marrakech | younasser', text: "Des histoires en arabe, français et anglais, par âge. À l'unité ou en pack. Livraison à Marrakech ou retrait au magasin.", folder: true });
  await page('/categories', { title: 'Fournitures scolaires et papeterie | younasser', text: 'Cahiers, stylos, cartables, bureau et jeux éducatifs. Livraison à Marrakech ou retrait au magasin.', folder: true });
  await page('/promotions', { title: 'Promotions | younasser', text: 'Les articles en promotion chez younasser, à Marrakech.' });
}

async function fromData(load) {
  const [products, categories, packs, schools] = await Promise.all(['products', 'categories', 'packs', 'schools'].map(read));
  if (!products.length) throw new Error('no product');
  const { getPrice, formatPrice } = await load('/src/lib/pricing.js');
  products.splice(0, products.length, ...(await load('/src/lib/compose.js')).withMadeStock(products));
  const { hasPrice, isSoldOut, shopTree } = await load('/src/lib/shop.js');
  const { packTotals, shortGrade, withPrices } = await load('/src/lib/schoolLists.js');

  const slugs = new Map(); // same rule as ProductsContext
  products.forEach(p => slugs.set(p.slug, (slugs.get(p.slug) || 0) + 1));
  for (const p of products) {
    const key = p.slug && slugs.get(p.slug) === 1 ? p.slug : p.id;
    if (p.isVisible === false || !p.name || !safe(key)) continue;
    const { price: normal } = getPrice(p);
    const from = p.hasVariants && p.variantMinPrice > 0;
    const price = from ? p.variantMinPrice : normal;
    const about = (p.shortDescription || p.description || '').replace(/\s+/g, ' ').trim();
    await page(`/produit/${key}`, {
      title: `${p.name} | younasser`,
      text: cut([hasPrice(p) ? `${formatPrice(price)}.` : 'Prix en boutique.', about, 'Livraison à Marrakech ou retrait au magasin.'].filter(Boolean).join(' '), 200),
      image: p.mainImage, updated: p.updated,
      data: hasPrice(p) ? {
        '@type': 'Product', name: p.name, ...(p.mainImage && { image: [p.mainImage] }), ...(about && { description: about }), ...(p.brand && { brand: { '@type': 'Brand', name: p.brand } }), ...(/^\d{13}$/.test(p.barcode || '') && { gtin13: p.barcode }),
        offers: { '@type': 'Offer', url: `${SITE}/produit/${encodeURI(key)}`, price: price.toFixed(2), priceCurrency: 'MAD', availability: `https://schema.org/${isSoldOut(p) ? 'OutOfStock' : 'InStock'}` },
      } : null,
    });
  }

  // Not there before the new rules are published: the other pages are made anyway.
  const { langAge, readSeries } = await load('/src/lib/stories.js');
  for (const s of await read('storySeries').catch(() => [])) {
    const r = readSeries(s, products);
    if (s.isVisible === false || !r.titles.length || !safe(s.id)) continue;
    await page(`/histoires/${s.id}`, {
      title: `${s.name}, histoires pour enfants | younasser`, image: s.image, updated: s.updated,
      text: cut([langAge(s, r.ages), `${formatPrice(r.price)} le livre`, r.pack && `Les ${r.pack.count} livres ensemble : ${formatPrice(r.pack.price)}`, r.titles.map(t => t.title).join(', ')].filter(Boolean).join('. '), 200),
    });
  }

  for (const c of shopTree(categories, products)) {
    const key = c.slug || c.id;
    if (safe(key)) await page(`/categories/${key}`, { title: `${c.name} | younasser`, text: cut(`${c.children.length ? `${c.children.map(x => x.name).join(', ')}. ` : ''}Livraison à Marrakech ou retrait au magasin.`, 200) });
  }

  const live = packs.filter(p => p.status !== 'draft');
  for (const s of schools) {
    const lists = live.filter(p => p.schoolId === s.id);
    if (lists.length && safe(s.id)) await page(`/packs/ecole/${s.id}`, { title: `Listes scolaires ${s.name} | younasser`, text: `Les listes de ${s.name} : ${lists.map(p => shortGrade(p.grade)).filter(Boolean).join(', ')}. On prépare tout.`, image: s.photo });
  }
  for (const p of live) {
    const key = p.slug || p.id;
    if (!safe(key)) continue;
    const { packPrice } = p.contents?.length ? packTotals(withPrices(p.contents, products), p) : p;
    const name = p.schoolId ? `Liste ${[shortGrade(p.grade), p.schoolName].filter(Boolean).join(', ')}` : p.name;
    await page(`/packs/${key}`, { title: `${name} | younasser`, text: `${packPrice > 0 ? `${formatPrice(packPrice)}. ` : ''}Toute la liste préparée. Décochez ce que vous avez déjà.`, image: p.mainImage, updated: p.updated });
  }
}

// The app "younasser Caisse" opens /admin: a real page, never the detour by 404.html,
// which would leave the app. Not in the sitemap.
const back = base.replace('/younasser.webmanifest', '/caisse.webmanifest').replace('<!--head-->', '<!--head--><meta name="robots" content="noindex" />');
for (const p of ['', '/login', '/pos', '/comptage', '/stock', '/commandes', '/produits']) {
  await mkdir(`${out}/admin${p}`, { recursive: true });
  for (const f of [`${out}/admin${p}.html`, `${out}/admin${p}/index.html`]) await writeFile(f, back);
}

await fixed();
if (api) {
  const vite = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
  try { await fromData(f => vite.ssrLoadModule(f)); } catch (err) {
    console.error(`::warning::Pages of the products not made (${err.message})`);
    // The hourly run changes nothing else: better keep the site as it is.
    if (process.env.GITHUB_EVENT_NAME === 'schedule') process.exitCode = 1;
  } finally { await vite.close(); }
} else console.warn('No Firebase project: only the fixed pages are made.');

await writeFile(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${map.join('\n')}\n</urlset>\n`);
console.log(`${map.length} pages for Google`);
