// "Escanear papel" in the browser: opens the photos, runs scanImage.js over
// them and joins the pages in one PDF. Nothing leaves the device here. Pages
// are kept as JPEG, not as open canvases, to spare the memory of the phone.
import { decode, draw, thumbnail, toBlob } from "./examUpload";
import { MAX_FILE_BYTES } from "./examFiles";
import { enhance, findPage, FULL_PAGE, pageSize, straighten, turned } from "./scanImage";
import { jpegsToPdf } from "./imagePdf";

const PHOTO_SIDE = 2800, SEARCH_SIDE = 400;
// Lets the screen show the "working" state before the heavy part.
const breathe = () => new Promise(resolve => setTimeout(resolve, 30));

function reduced(source, width, height, side) {
  const scale = Math.min(1, side / Math.max(width, height));
  return draw(source, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
}
const pixels = canvas => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
// Safari only gives the memory back when the canvas is emptied.
const release = canvas => { canvas.width = 0; canvas.height = 0; };

let nextId = 0;
export async function openScan(file) {
  await breathe();
  const image = await decode(file);
  const canvas = reduced(image, image.naturalWidth, image.naturalHeight, PHOTO_SIDE);
  const { width, height } = canvas;
  // Halving first keeps thin edges of the sheet from flickering away.
  const half = reduced(canvas, width, height, SEARCH_SIDE * 2), small = reduced(half, half.width, half.height, SEARCH_SIDE);
  const corners = findPage(pixels(small));
  const photo = await toBlob(canvas, 0.92);
  [canvas, half, small].forEach(release);
  nextId += 1;
  return { id: nextId, photo, photoUrl: URL.createObjectURL(photo), photoWidth: width, photoHeight: height, corners: corners || FULL_PAGE, found: Boolean(corners), mode: "document", turns: 0 };
}

// Returns the page with its finished picture, replacing the one it had.
export async function processScan(page) {
  await breathe();
  const image = await decode(page.photo), source = draw(image, page.photoWidth, page.photoHeight), data = pixels(source);
  release(source);
  const corners = turned(page.corners, page.turns);
  const result = enhance(straighten(data, corners, pageSize(corners, page.photoWidth, page.photoHeight)), page.mode);
  const canvas = document.createElement("canvas");
  canvas.width = result.width; canvas.height = result.height;
  canvas.getContext("2d").putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
  const blob = await toBlob(canvas, 0.82);
  release(canvas);
  if (page.url) URL.revokeObjectURL(page.url);
  return { ...page, blob, url: URL.createObjectURL(blob), width: result.width, height: result.height };
}

export function forgetScans(pages) { pages.forEach(page => { URL.revokeObjectURL(page.photoUrl); if (page.url) URL.revokeObjectURL(page.url); }); }

const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer());

// Same shape as preparePdf, ready for the "Guardar exame" form.
export async function scansToPdf(pages) {
  await breathe();
  let images = [];
  for (const page of pages) images.push({ bytes: await bytesOf(page.blob), width: page.width, height: page.height });
  let pdf = jpegsToPdf(images);
  for (const [side, quality] of [[2200, 0.65], [1700, 0.6]]) {
    if (pdf.length <= MAX_FILE_BYTES) break;
    images = [];
    for (const page of pages) {
      const canvas = reduced(await decode(page.blob), page.width, page.height, side);
      images.push({ width: canvas.width, height: canvas.height, bytes: await bytesOf(await toBlob(canvas, quality)) });
      release(canvas);
    }
    pdf = jpegsToPdf(images);
  }
  if (pdf.length > MAX_FILE_BYTES) throw new Error("Este PDF passou de 10 MB. Tire uma página e guarde em dois exames.");
  const first = await decode(pages[0].blob);
  const cover = await thumbnail(first, first.naturalWidth, first.naturalHeight, true);
  return { format: "pdf", pages: [new Blob([pdf], { type: "application/pdf" })], thumb: cover, pageCount: pages.length, filename: "scan.pdf", scanned: true };
}
