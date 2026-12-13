/**
 * pdf.js yalnızca gerektiğinde yüklenir (kod bölme). Değerlendirme (eval) kapalı, çalışan dosyası aynı adresten.
 */
let lib = null;
export async function loadPdfjs() {
  if (lib) return lib;
  const m = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  m.GlobalWorkerOptions.workerSrc = worker;
  lib = m;
  return m;
}

/** PDF'i (URL ya da ArrayBuffer) açar. */
export async function openPdf(src) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ ...(typeof src === 'string' ? { url: src } : { data: src }), isEvalSupported: false, disableAutoFetch: true, enableXfa: false });
  return task.promise;
}

/** PDF sayfasını verilen genişlikte bir ImageBitmap'e çizer. */
export async function renderPdfPage(doc, n, width) {
  const page = await doc.getPage(n);
  const vp0 = page.getViewport({ scale: 1 });
  const scale = width / vp0.width;
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  page.cleanup();
  return c;
}
