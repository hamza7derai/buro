import { cents } from './purchases';

// Reads a bon de livraison: a PDF made by a computer (it holds real text, a scan
// holds only a picture), or a prepared file.
export const toNumber = s => {
  const t = String(s).replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const m = t.match(/^(.*?)([.,](\d{1,2}))?$/); // "3 450,00", "1,620.48", "24"
  const n = Number(m[1].replace(/[.,]/g, '') + (m[3] ? `.${m[3]}` : ''));
  return Number.isFinite(n) ? n : null;
};

// Which numbers of a row are quantity, price, discount and total? Those for which
// quantity × price − discount = total. Nothing else has to be known of the layout.
function solve(cells) {
  const n = cells.length;
  for (let t = 0; t < n; t++) for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) {
    if (t === q || t === p || q === p || !Number.isInteger(cells[q].n) || !cells[q].n || !cells[p].n || !cells[t].n) continue;
    // Quantity and price are told apart by the way they are written: 15 and 24,00.
    if (!/[.,]\d{1,2}$/.test(cells[p].s.trim()) && /[.,]\d{1,2}$/.test(cells[q].s.trim())) continue;
    for (let d = -1; d < n; d++) {
      if (d === t || d === q || d === p || (d >= 0 && cells[d].n >= 100)) continue;
      if (d < 0 && n > 3 && cells.some((c, i) => i !== t && i !== q && i !== p && c.n > 0 && c.n < 100)) continue;
      const discount = d < 0 ? 0 : cells[d].n;
      if (Math.abs(cells[q].n * cells[p].n * (1 - discount / 100) - cells[t].n) < 0.011) return { qty: cells[q].n, listPrice: cells[p].n, discount, total: cells[t].n, used: [t, q, p, d].filter(i => i >= 0).map(i => cells[i]) };
    }
  }
  return null;
}

// `pages`: [[{ s, x, y }]], y going up as in a PDF.
export function readBonText(pages) {
  const lines = [];
  const all = pages.flat();
  for (const items of pages) {
    const cells = items.map(i => ({ ...i, n: toNumber(i.s) }));
    const rows = [];
    const done = new Set();
    cells.filter(c => c.n !== null).sort((a, b) => b.y - a.y).forEach(c => {
      if (done.has(c)) return;
      const near = cells.filter(o => o.n !== null && !done.has(o) && Math.abs(o.y - c.y) < 4);
      const found = near.length >= 3 && solve(near);
      if (found) { found.used.forEach(u => done.add(u)); rows.push({ ...found, y: c.y, left: Math.min(...found.used.map(u => u.x)), right: Math.max(...found.used.map(u => u.x)) }); }
    });
    if (!rows.length) continue;
    // The code stands at one end of the row, the name between it and the numbers.
    const left = Math.min(...rows.map(r => r.left));
    const right = Math.max(...rows.map(r => r.right));
    const texts = cells.filter(c => !done.has(c) && c.s.trim() && (c.x < left - 5 || c.x > right + 5));
    const isCode = c => /^[\w./-]{2,20}$/.test(c.s.trim());
    const ends = texts.filter(c => isCode(c) && rows.some(r => Math.abs(r.y - c.y) < 9));
    const edge = ends.length ? (ends[0].x < left ? Math.min(...ends.map(c => c.x)) : Math.max(...ends.map(c => c.x))) : null;
    rows.forEach(r => { r.at = ends.filter(c => Math.abs(c.x - edge) < 12).sort((a, b) => Math.abs(a.y - r.y) - Math.abs(b.y - r.y))[0]; if (r.at && Math.abs(r.at.y - r.y) > 9) r.at = null; r.top = Math.max(r.y, r.at?.y ?? r.y); });
    rows.forEach((r, i) => {
      const end = rows[i + 1]?.top ?? r.top - 32;
      const name = texts.filter(c => c !== r.at && !(ends.includes(c) && Math.abs(c.x - edge) < 12) && c.y <= r.top + 3 && c.y > end + 3).sort((a, b) => b.y - a.y || a.x - b.x).map(c => c.s.trim()).join(' ');
      lines.push({ code: r.at?.s.trim() || '', name: name.replace(/\s+/g, ' '), qty: r.qty, listPrice: r.listPrice, discount: r.discount });
    });
  }
  if (!lines.length) return null;
  const sum = cents(lines.reduce((s, l) => s + cents(l.qty * l.listPrice * (1 - l.discount / 100)), 0));
  const net = all.find(i => /net\s*[aà]\s*payer|total\s*ttc/i.test(i.s));
  const totals = all.map(i => toNumber(i.s)).filter(n => n !== null);
  const beside = net && all.filter(i => toNumber(i.s) !== null && Math.abs(i.y - net.y) < 8).map(i => toNumber(i.s)).sort((a, b) => b - a)[0];
  const text = all.map(i => i.s).join(' ');
  const date = text.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/);
  return {
    number: (text.match(/\b\d{2}\/\d{3}-[A-Z]{2}\d+\b/) || text.match(/(?:N°|N\.|Num[ée]ro)\s*:?\s*([\w/-]*\d[\w/-]*)/i) || [])[0]?.replace(/^(N°|N\.|Num[ée]ro)\s*:?\s*/i, '') || '',
    date: date ? `${date[3]}-${date[2]}-${date[1]}` : '',
    paperTotal: totals.includes(sum) ? sum : beside || 0,
    facture: /facture/i.test(text) && !/bon de (livraison|sortie)/i.test(text), lines,
  };
}

export async function readBonFile(file) {
  if (/\.json$/i.test(file.name)) {
    const d = JSON.parse(await file.text());
    if (d.younasser !== 'arrivage' || !Array.isArray(d.lines)) throw new Error('format');
    return { supplier: d.supplier || '', number: String(d.number || ''), date: d.date || '', paperTotal: Number(d.total) || 0, facture: !!d.facture, oldBon: d.stock === false, lines: d.lines.map(l => ({ code: String(l.code || ''), name: String(l.name || ''), qty: Number(l.qty) || 0, listPrice: Number(l.price) || 0, discount: Number(l.discount) || 0, sell: Number(l.sell) || null, shelf: l.shelf || null, tags: l.tags || [] })) };
  }
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) pages.push((await (await pdf.getPage(n)).getTextContent()).items.filter(i => i.str?.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5] })));
  if (!pages.flat().length) throw new Error('scan');
  const out = readBonText(pages);
  if (!out) throw new Error('empty');
  return out;
}
