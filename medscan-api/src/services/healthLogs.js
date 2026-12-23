const { validDate } = require("./careValidation");

const DAY = 86400000;
const CYCLE_FLOWS = ["spotting", "light", "medium", "heavy"];
const CYCLE_SYMPTOMS = ["cramps", "headache", "mood", "bloating", "breast_tenderness", "acne", "fatigue", "nausea", "back_pain"];
const PREVENTIVE_EXAMS = ["mammography", "fit", "hpv", "cholesterol", "glucose", "prostate"];
const FEELINGS = ["better", "same", "worse"];

const dayNumber = date => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
const fromDayNumber = number => new Date(number * DAY).toISOString().slice(0, 10);
const todayIso = () => new Date().toISOString().slice(0, 10);

// Grouping key for free-text names: "Glicose ", "glicose" and "GLICOSE" are the
// same exam; accents are ignored so "Hemoglobina glicada" matches with or
// without them.
function nameKey(value) {
  return String(value).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}

function text(body, field, max, { required = false, label = field } = {}) {
  const raw = body[field];
  if (raw != null && typeof raw !== "string") throw new Error(`Preencha ${label} com texto.`);
  const value = (raw || "").trim();
  if (required && !value) throw new Error(`Informe ${label}.`);
  if (value.length > max) throw new Error(`${label[0].toUpperCase()}${label.slice(1)} excede ${max} caracteres.`);
  return value;
}

function number(raw, label, { optional = false } = {}) {
  if (optional && (raw === undefined || raw === null || raw === "")) return null;
  if (typeof raw === "boolean" || raw === null || raw === undefined || raw === "") throw new Error(`Informe ${label}.`);
  const value = Number(typeof raw === "string" ? raw.trim().replace(",", ".") : raw);
  if (!Number.isFinite(value) || Math.abs(value) >= 1e7) throw new Error(`${label[0].toUpperCase()}${label.slice(1)} precisa ser um número.`);
  return value;
}

function pastDate(value, label, today = todayIso()) {
  if (!validDate(value)) throw new Error(`Informe ${label} válida.`);
  if (value > today && dayNumber(value) - dayNumber(today) > 1) throw new Error(`${label[0].toUpperCase()}${label.slice(1)} não pode estar no futuro.`);
  return value;
}

function validateCycle(body, today) {
  const startDate = pastDate(body.startDate, "a data de início", today);
  const endDate = body.endDate ? pastDate(body.endDate, "a data de término", today) : "";
  if (endDate && endDate < startDate) throw new Error("O término não pode ser anterior ao início.");
  if (endDate && dayNumber(endDate) - dayNumber(startDate) > 20) throw new Error("Um período registrado pode durar no máximo 21 dias. Confira as datas.");
  const flow = body.flow || "";
  if (flow && !CYCLE_FLOWS.includes(flow)) throw new Error("Intensidade do fluxo inválida.");
  const symptoms = body.symptoms == null ? [] : body.symptoms;
  if (!Array.isArray(symptoms) || symptoms.some(item => !CYCLE_SYMPTOMS.includes(item))) throw new Error("Sintoma do ciclo inválido.");
  return { startDate, endDate, flow, symptoms: [...new Set(symptoms)], notes: text(body, "notes", 1000, { label: "as observações" }) };
}

function validateLab(body, today) {
  const name = text(body, "name", 120, { required: true, label: "o nome do exame" });
  const value = number(body.value, "o resultado");
  const referenceMin = number(body.referenceMin, "o valor mínimo de referência", { optional: true });
  const referenceMax = number(body.referenceMax, "o valor máximo de referência", { optional: true });
  if (referenceMin != null && referenceMax != null && referenceMin > referenceMax) throw new Error("O mínimo de referência não pode ser maior que o máximo.");
  return {
    name, key: nameKey(name), value, unit: text(body, "unit", 30, { label: "a unidade" }), referenceMin, referenceMax,
    date: pastDate(body.date, "a data da coleta", today), lab: text(body, "lab", 120, { label: "o laboratório" }), notes: text(body, "notes", 1000, { label: "as observações" })
  };
}

function validateSymptom(body, now = Date.now()) {
  const symptom = text(body, "symptom", 80, { required: true, label: "o sintoma" });
  const intensity = number(body.intensity, "a intensidade");
  if (!Number.isInteger(intensity) || intensity < 0 || intensity > 10) throw new Error("A intensidade vai de 0 a 10.");
  const feeling = body.feeling || "";
  if (feeling && !FEELINGS.includes(feeling)) throw new Error("Escolha se melhorou, ficou igual ou piorou.");
  const recordedAt = body.recordedAt ? new Date(body.recordedAt) : new Date(now);
  if (!Number.isFinite(recordedAt.getTime()) || recordedAt.getTime() > now + 60000) throw new Error("Informe uma data válida, sem horário futuro.");
  return { symptom, key: nameKey(symptom), intensity, feeling, recordedAt, notes: text(body, "notes", 1000, { label: "as observações" }) };
}

function validatePreventive(body, today) {
  if (!PREVENTIVE_EXAMS.includes(body.exam)) throw new Error("Exame preventivo inválido.");
  const date = pastDate(body.date, "a data do exame", today);
  const nextDate = body.nextDate || "";
  if (nextDate && !validDate(nextDate)) throw new Error("Informe uma data válida para repetir o exame.");
  if (nextDate && nextDate <= date) throw new Error("A data para repetir precisa ser depois do exame.");
  return { exam: body.exam, date, nextDate, followsRule: body.followsRule === true };
}

// Calendar estimates only. Cycles longer than 90 days or shorter than 10 are
// treated as gaps in the log, not as real cycles.
function cycleSummary(entries, today = todayIso()) {
  const starts = [...new Set(entries.map(entry => entry.startDate))].sort();
  if (!starts.length) return { count: 0, lastStart: null, averageCycle: null, averagePeriod: null, variation: null, cycleDay: null, nextStart: null, daysUntilNext: null, fertileWindow: null };
  const lengths = starts.slice(1).map((start, index) => dayNumber(start) - dayNumber(starts[index])).filter(length => length >= 10 && length <= 90).slice(-6);
  const periods = entries.filter(entry => entry.endDate).map(entry => dayNumber(entry.endDate) - dayNumber(entry.startDate) + 1).slice(0, 6);
  const average = list => list.length ? Math.round(list.reduce((sum, value) => sum + value, 0) / list.length) : null;
  const averageCycle = average(lengths);
  const lastStart = starts.at(-1);
  const nextNumber = averageCycle ? dayNumber(lastStart) + averageCycle : null;
  const ovulation = nextNumber != null ? nextNumber - 14 : null;
  return {
    count: starts.length,
    lastStart,
    averageCycle,
    averagePeriod: average(periods),
    variation: lengths.length > 1 ? Math.max(...lengths) - Math.min(...lengths) : null,
    lengths,
    cycleDay: dayNumber(today) - dayNumber(lastStart) + 1,
    nextStart: nextNumber != null ? fromDayNumber(nextNumber) : null,
    daysUntilNext: nextNumber != null ? nextNumber - dayNumber(today) : null,
    fertileWindow: ovulation != null ? { start: fromDayNumber(ovulation - 5), end: fromDayNumber(ovulation + 1) } : null
  };
}

// Each exam over time. A change is only computed between results with the same
// unit; the "outside" flag uses the range printed on that same report.
function labGroups(results) {
  const groups = new Map();
  for (const result of [...results].sort((a, b) => a.date.localeCompare(b.date) || String(a._id).localeCompare(String(b._id)))) {
    if (!groups.has(result.key)) groups.set(result.key, []);
    groups.get(result.key).push(result);
  }
  return [...groups.entries()].map(([key, points]) => {
    const latest = points.at(-1), previous = points.at(-2) || null;
    const sameUnit = previous && (previous.unit || "").toLowerCase() === (latest.unit || "").toLowerCase();
    const change = sameUnit ? Number((latest.value - previous.value).toFixed(4)) : null;
    const outside = latest.referenceMax != null && latest.value > latest.referenceMax ? "above" : latest.referenceMin != null && latest.value < latest.referenceMin ? "below" : null;
    return {
      key, name: latest.name, unit: latest.unit, count: points.length,
      points: points.map(point => ({ _id: point._id, date: point.date, value: point.value, unit: point.unit, referenceMin: point.referenceMin, referenceMax: point.referenceMax, lab: point.lab })),
      latest, previous, change,
      changePercent: change != null && previous.value !== 0 ? Number((change / Math.abs(previous.value) * 100).toFixed(1)) : null,
      unitMismatch: Boolean(previous && !sameUnit),
      outside
    };
  }).sort((a, b) => b.latest.date.localeCompare(a.latest.date) || a.name.localeCompare(b.name));
}

// Per symptom: compares the two latest intensities. Without a previous entry
// the user's own "better/worse" answer is used.
function symptomTrends(logs) {
  const groups = new Map();
  for (const log of [...logs].sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt))) {
    if (!groups.has(log.key)) groups.set(log.key, []);
    groups.get(log.key).push(log);
  }
  return [...groups.entries()].map(([key, entries]) => {
    const latest = entries[0], previous = entries[1] || null, first = entries.at(-1);
    const delta = previous ? latest.intensity - previous.intensity : null;
    const trend = delta == null ? (latest.feeling || null) : delta < 0 ? "better" : delta > 0 ? "worse" : "same";
    return { key, symptom: latest.symptom, count: entries.length, latest, previous, delta, trend, firstAt: first.recordedAt, firstIntensity: first.intensity, points: entries.slice(0, 30).reverse().map(entry => ({ _id: entry._id, at: entry.recordedAt, intensity: entry.intensity, feeling: entry.feeling })) };
  }).sort((a, b) => new Date(b.latest.recordedAt) - new Date(a.latest.recordedAt));
}

module.exports = { CYCLE_FLOWS, CYCLE_SYMPTOMS, FEELINGS, PREVENTIVE_EXAMS, nameKey, validateCycle, validateLab, validateSymptom, validatePreventive, cycleSummary, labGroups, symptomTrends, todayIso };
