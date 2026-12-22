const crypto = require("crypto");
const ExamFile = require("../models/ExamFile");
const LabResult = require("../models/LabResult");
const storage = require("./examStorage");
const { validDate } = require("./careValidation");
const { nameKey, todayIso } = require("./healthLogs");

const TYPES = ["blood", "image", "heart", "other"];
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MB = 1024 * 1024;
const MAX_FILE_BYTES = 10 * MB, MAX_UPLOAD_BYTES = 25 * MB, MAX_PHOTOS = 10, MAX_THUMB_BYTES = MB;
const EXAM_CONSENT_VERSION = 1;
const quotaBytes = () => (Number(process.env.EXAM_QUOTA_MB) > 0 ? Number(process.env.EXAM_QUOTA_MB) : 300) * MB;

const bad = message => Object.assign(new Error(message), { status: 400 });

// The declared type comes from the client; the first bytes decide.
function sniff(buffer) {
  if (buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

function cleanDetails(body, today = todayIso()) {
  const text = (value, max, label) => {
    if (value != null && typeof value !== "string") throw bad(`Preencha ${label} com texto.`);
    const clean = (value || "").trim().replace(/\s+/g, " ");
    if (clean.length > max) throw bad(`Use até ${max} caracteres para ${label}.`);
    return clean;
  };
  const name = text(body.name, 120, "o nome do exame");
  if (!name) throw bad("Informe o nome do exame.");
  if (!TYPES.includes(body.type)) throw bad("Escolha o tipo do exame.");
  if (!validDate(body.date)) throw bad("Informe uma data válida para o exame.");
  // One day of slack: the phone can already be on the next day.
  if (Date.parse(body.date) - Date.parse(today) > 86400000) throw bad("A data do exame não pode estar no futuro.");
  return { name, key: nameKey(name) || name.toLowerCase(), type: body.type, date: body.date, lab: text(body.lab, 120, "o laboratório") };
}

// One PDF, or one to ten photos. Returns the format and the real type of each.
function checkFiles(files = [], thumb = null) {
  if (!files.length) throw bad("Escolha um PDF ou uma foto do exame.");
  const pages = files.map(file => ({ buffer: file.buffer, mime: sniff(file.buffer) }));
  if (pages.some(page => !page.mime)) throw bad("Envie um PDF ou uma foto em JPEG, PNG ou WebP.");
  const pdf = pages.some(page => page.mime === "application/pdf");
  if (pdf && pages.length > 1) throw bad("Envie um PDF por vez, ou só fotos.");
  if (pages.length > MAX_PHOTOS) throw bad(`Envie até ${MAX_PHOTOS} fotos por exame.`);
  const cover = thumb ? { buffer: thumb.buffer, mime: sniff(thumb.buffer) } : null;
  if (cover && (!cover.mime || cover.mime === "application/pdf" || cover.buffer.length > MAX_THUMB_BYTES)) throw bad("A miniatura do exame não é uma imagem válida.");
  return { format: pdf ? "pdf" : "photo", pages, thumb: cover };
}

const newKey = (userId, mime) => `exames/${userId}/${crypto.randomUUID()}.${EXTENSIONS[mime]}`;

async function usedBytes(userId) {
  const [total] = await ExamFile.aggregate([{ $match: { userId } }, { $group: { _id: null, bytes: { $sum: "$bytes" } } }]);
  return total?.bytes || 0;
}

const keysOf = file => [...(file.pages || []).map(page => page.key), ...(file.thumb ? [file.thumb.key] : [])];

// What the app receives: never the storage keys.
const view = file => ({ _id: file._id, monitoredPersonId: file.monitoredPersonId, name: file.name, key: file.key, type: file.type, date: file.date, lab: file.lab, format: file.format, pageCount: file.pageCount, files: (file.pages || []).length, hasThumb: Boolean(file.thumb), bytes: file.bytes, createdAt: file.createdAt });

// Deletes the bytes first and the record after, so a storage failure leaves
// the record in place and the person can try again.
async function removeExamFiles(query) {
  const files = await ExamFile.find(query).lean();
  for (const file of files) {
    for (const key of keysOf(file)) await storage.remove(key);
    await ExamFile.deleteOne({ _id: file._id, userId: file.userId });
    await LabResult.updateMany({ userId: file.userId, examFileId: file._id }, { $set: { examFileId: null } });
  }
  return files.length;
}

function downloadName(file, index = 0) {
  const page = file.pages[index];
  const base = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "exame";
  return `${file.date}-${base}${file.pages.length > 1 ? `-pagina-${index + 1}` : ""}.${EXTENSIONS[page.mime]}`;
}

// Sends one page (or the thumbnail) of a file the caller already authorized.
async function sendPage(res, file, part, { download = false } = {}) {
  const index = Number(part);
  const page = part === "thumb" ? file.thumb : Number.isInteger(index) && index >= 0 ? file.pages[index] : null;
  const missing = () => res.status(404).json({ message: "Arquivo não encontrado." });
  if (!page) return missing();
  const buffer = await storage.get(page.key);
  if (!buffer) return missing();
  res.set("Content-Type", page.mime);
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "private, no-store");
  res.set("Content-Security-Policy", "default-src 'none'; sandbox");
  res.set("Content-Disposition", download || page.mime === "application/pdf" ? `attachment; filename="${part === "thumb" ? "miniatura.jpg" : downloadName(file, index)}"` : "inline");
  return res.send(buffer);
}

module.exports = { TYPES, MAX_FILE_BYTES, MAX_UPLOAD_BYTES, MAX_PHOTOS, EXAM_CONSENT_VERSION, quotaBytes, sniff, cleanDetails, checkFiles, newKey, usedBytes, keysOf, view, removeExamFiles, downloadName, sendPage };
