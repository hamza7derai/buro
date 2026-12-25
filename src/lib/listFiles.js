const toBlob = canvas => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.82));
const WIDTH = 1650; // enough to print an A4 page sharply

async function pagesOfPdf(file) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    pages.push(await toBlob(canvas));
  }
  return pages;
}

async function pageOfPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, WIDTH / Math.min(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return toBlob(canvas);
}

// Reads PDFs, photos, or a prepared list file. One entry per page:
// { blob, grade, lines }, plus the school and year when the file says them.
export async function readListFiles(files) {
  const out = { school: '', year: '', pages: [] };
  for (const file of files) {
    if (/\.json$/i.test(file.name)) {
      const data = JSON.parse(await file.text());
      if (data.younasser !== 'listes' || !Array.isArray(data.pages)) throw new Error('format');
      out.school = data.school || '';
      out.year = data.year || '';
      for (const p of data.pages) out.pages.push({ blob: await (await fetch(p.image)).blob(), grade: p.grade || '', lines: p.lines || [] });
    } else if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      out.pages.push(...(await pagesOfPdf(file)).map(blob => ({ blob, grade: '', lines: [] })));
    } else if (file.type.startsWith('image/')) {
      out.pages.push({ blob: await pageOfPhoto(file), grade: '', lines: [] });
    } else throw new Error('format');
  }
  return out;
}
