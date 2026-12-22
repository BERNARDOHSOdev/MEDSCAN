// PDF rendering in the browser with pdf.js, loaded only when a PDF is opened.
// scripts/copy-pdfjs.cjs puts the library in /vendor/pdfjs before the build,
// so it stays out of the app's main bundle and comes from the same site.
const BASE = "/vendor/pdfjs/";
let library;

function load() {
  if (!library) {
    // Kept away from Metro, which would try to bundle the address.
    const importUrl = new Function("url", "return import(url)");
    library = importUrl(`${window.location.origin}${BASE}pdf.min.js`).then(pdfjs => {
      pdfjs.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.min.js`;
      return pdfjs;
    }).catch(error => { library = null; throw error; });
  }
  return library;
}

export async function openPdf(blob) {
  const pdfjs = await load();
  const data = new Uint8Array(await blob.arrayBuffer());
  return pdfjs.getDocument({ data, cMapUrl: `${BASE}cmaps/`, cMapPacked: true, standardFontDataUrl: `${BASE}standard_fonts/`, wasmUrl: `${BASE}wasm/`, isEvalSupported: false }).promise;
}

export const isPasswordError = error => error?.name === "PasswordException";

export async function renderPdfPage(pdf, number, width) {
  const page = await pdf.getPage(number);
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: "#FFFFFF" }).promise;
  page.cleanup();
  return canvas;
}
