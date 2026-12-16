// Frequent exams to speed up typing. Units are the ones most Brazilian labs
// print; the user can change them. No reference ranges here on purpose: they
// vary by lab and method and must be copied from the report.
export const COMMON_EXAMS = [
  ["Glicose em jejum", "mg/dL"], ["Hemoglobina glicada (HbA1c)", "%"], ["Colesterol total", "mg/dL"], ["LDL", "mg/dL"], ["HDL", "mg/dL"],
  ["Triglicerídeos", "mg/dL"], ["Creatinina", "mg/dL"], ["Ureia", "mg/dL"], ["TSH", "µUI/mL"], ["T4 livre", "ng/dL"],
  ["Vitamina D (25-OH)", "ng/mL"], ["Vitamina B12", "pg/mL"], ["Hemoglobina", "g/dL"], ["Ferritina", "ng/mL"], ["Ácido úrico", "mg/dL"],
  ["PCR", "mg/L"], ["TGO (AST)", "U/L"], ["TGP (ALT)", "U/L"], ["Plaquetas", "mil/mm³"], ["Leucócitos", "/mm³"]
].map(([name, unit]) => ({ name, unit }));

const key = value => String(value).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();

export function suggestExams(text, existing = []) {
  const query = key(text);
  const names = new Map();
  for (const item of [...existing, ...COMMON_EXAMS]) if (!names.has(key(item.name))) names.set(key(item.name), item);
  return [...names.values()].filter(item => !query || key(item.name).includes(query)).slice(0, 8);
}

export const formatNumber = value => value == null ? "–" : Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const parseNumber = text => { const value = Number(String(text).trim().replace(/\./g, (match, offset, all) => all.includes(",") ? "" : match).replace(",", ".")); return String(text).trim() && Number.isFinite(value) ? value : null; };
// "0,6 a 1,1", "até 130", "a partir de 30", as the report range was typed.
export const referenceLabel = (min, max) => min != null && max != null ? `${formatNumber(min)} a ${formatNumber(max)}` : max != null ? `até ${formatNumber(max)}` : min != null ? `a partir de ${formatNumber(min)}` : "";
