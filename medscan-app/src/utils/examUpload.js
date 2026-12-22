// Choosing and preparing exam files in the browser: photos are reduced to a
// readable size before they leave the phone, and every exam gets a thumbnail.
import { Platform } from "react-native";
import { isPasswordError, openPdf, renderPdfPage } from "./pdf";
import { MAX_FILE_BYTES, MAX_PHOTOS, MAX_UPLOAD_BYTES } from "./examFiles";

const PHOTO_SIDE = 2200;
const THUMB = { width: 480, height: 518 };

// kind: "camera" | "gallery" | "pdf". Resolves with [] when nothing is chosen.
export function chooseFiles(kind) {
  if (Platform.OS !== "web") return Promise.reject(new Error("Por enquanto, guarde exames pelo site do MEDSCAN."));
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = kind === "pdf" ? "application/pdf,.pdf" : "image/*";
    if (kind === "camera") input.setAttribute("capture", "environment");
    if (kind === "gallery") input.multiple = true;
    input.style.display = "none";
    const finish = files => { input.remove(); resolve(files); };
    input.addEventListener("change", () => finish([...(input.files || [])]));
    input.addEventListener("cancel", () => finish([]));
    document.body.appendChild(input);
    input.click();
  });
}

export const toBlob = (canvas, quality) => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Não foi possível preparar a imagem.")), "image/jpeg", quality));

export async function decode(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch { throw new Error("Não foi possível abrir essa foto. Tente uma imagem em JPEG ou PNG."); }
  finally { URL.revokeObjectURL(url); }
}

export function draw(source, width, height, crop) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#FFFFFF"; context.fillRect(0, 0, width, height);
  if (crop) context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  else context.drawImage(source, 0, 0, width, height);
  return canvas;
}

// Fills the card: the top of a document, the center of a photo.
export function thumbnail(source, sourceWidth, sourceHeight, top) {
  const ratio = THUMB.width / THUMB.height;
  const width = Math.min(sourceWidth, sourceHeight * ratio), height = width / ratio;
  return toBlob(draw(source, THUMB.width, THUMB.height, { x: (sourceWidth - width) / 2, y: top ? 0 : (sourceHeight - height) / 2, width, height }), 0.8);
}

export async function preparePhotos(files) {
  if (files.length > MAX_PHOTOS) throw new Error(`Escolha até ${MAX_PHOTOS} fotos por exame.`);
  const pages = []; let thumb = null;
  for (const file of files) {
    const image = await decode(file);
    const scale = Math.min(1, PHOTO_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    pages.push(await toBlob(draw(image, Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale)), 0.85));
    if (!thumb) thumb = await thumbnail(image, image.naturalWidth, image.naturalHeight, false);
  }
  if (pages.reduce((sum, page) => sum + page.size, 0) > MAX_UPLOAD_BYTES) throw new Error("Essas fotos juntas passam de 24 MB. Guarde em dois exames.");
  return { format: "photo", pages, thumb, pageCount: pages.length, filename: files[0].name };
}

export async function preparePdf(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error("Esse PDF passa de 10 MB, o limite por arquivo.");
  if (await file.slice(0, 5).text() !== "%PDF-") throw new Error("Esse arquivo não é um PDF válido.");
  const prepared = { format: "pdf", pages: [file], thumb: null, pageCount: 1, filename: file.name };
  // Without a preview (locked or unusual PDF) the exam is still kept.
  let pdf;
  try {
    pdf = await openPdf(file);
    prepared.pageCount = pdf.numPages;
    const canvas = await renderPdfPage(pdf, 1, 960);
    prepared.thumb = await thumbnail(canvas, canvas.width, canvas.height, true);
  } catch (error) { prepared.locked = isPasswordError(error); }
  finally { pdf?.loadingTask?.destroy?.(); }
  return prepared;
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.rel = "noopener";
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
