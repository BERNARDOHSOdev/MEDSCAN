// Pure helpers for "Meus exames": types, filters, grouping and comparison.
export const EXAM_TYPES = [
  { id: "blood", label: "Sangue" }, { id: "image", label: "Imagem" },
  { id: "heart", label: "Coração" }, { id: "other", label: "Outros" }
];
export const EXAM_FILTERS = [{ id: "all", label: "Todos" }, { id: "pdf", label: "PDFs" }, { id: "photo", label: "Fotos" }, ...EXAM_TYPES];
export const typeLabel = id => EXAM_TYPES.find(type => type.id === id)?.label || "Outros";
export const MAX_PHOTOS = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 24 * 1024 * 1024;

const plain = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filterExams(files, { person = "all", filter = "all", query = "" } = {}) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return files.filter(file => (person === "all" || file.monitoredPersonId === person)
    && (filter === "all" || file.type === filter || file.format === filter)
    && words.every(word => plain([file.name, file.lab, typeLabel(file.type), ...(file.results || []).map(result => result.name)].join(" ")).includes(word)));
}

// [{ year: "2026", files: [...] }], newest first.
export function examsByYear(files) {
  const years = new Map();
  for (const file of [...files].sort((a, b) => b.date.localeCompare(a.date))) {
    const year = file.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(file);
  }
  return [...years].map(([year, list]) => ({ year, files: list }));
}

// The same exam, of the same person, right before this one.
export function previousExam(file, files) {
  return files.filter(other => other._id !== file._id && other.key === file.key && other.monitoredPersonId === file.monitoredPersonId && other.date < file.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

// Values present in both documents with the same unit. Describes the change
// without judging it.
export function compareExams(before, now) {
  const old = new Map((before.results || []).map(result => [result.key, result]));
  return (now.results || []).filter(result => old.has(result.key)).map(result => {
    const first = old.get(result.key), sameUnit = plain(first.unit) === plain(result.unit);
    return { key: result.key, name: result.name, unit: result.unit, beforeUnit: first.unit, sameUnit, before: first.value, now: result.value, change: sameUnit ? Number((result.value - first.value).toFixed(3)) : null, referenceMin: result.referenceMin, referenceMax: result.referenceMax };
  });
}

export const formatLabel = file => file.format === "pdf" ? `PDF${file.pageCount > 1 ? ` · ${file.pageCount} pág.` : ""}` : file.files > 1 ? `${file.files} fotos` : "Foto";
export const sizeLabel = bytes => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round((bytes || 0) / 1024))} KB`;

// "Hemograma_2026-final.pdf" -> "Hemograma 2026 final"; camera names give "".
export function nameFromFile(filename) {
  const name = String(filename || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  if (!/\p{L}{3}/u.test(name) || /^(img|image|imagem|foto|photo|dsc|pxl|scan|document|documento|laudo|resultado|whatsapp|screenshot|captura)\b/i.test(name)) return "";
  return (name[0].toUpperCase() + name.slice(1)).slice(0, 120);
}
