// Manual vital signs. Slider ranges and limits only guide typing and mirror the
// API validation; they are not clinical reference ranges.
export const VITAL_TYPES = [
  { id: "bloodPressure", title: "Pressão arterial", short: "Pressão", icon: "heart-pulse", color: "#498DB4", darkColor: "#83B8D7", unit: "mmHg",
    fields: [
      { key: "systolic", label: "Sistólica", unit: "mmHg", min: 60, max: 220, step: 1, initial: 120, ticks: [60, 80, 100, 120, 140, 160, 180, 200, 220], limits: [50, 260] },
      { key: "diastolic", label: "Diastólica", unit: "mmHg", min: 40, max: 140, step: 1, initial: 80, ticks: [40, 60, 80, 100, 120, 140], limits: [30, 160] }
    ] },
  { id: "heartRate", title: "Frequência cardíaca", short: "Frequência", icon: "heart-outline", color: "#C36F7B", darkColor: "#D9949F", unit: "bpm",
    fields: [{ key: "heartRate", label: "Frequência", unit: "bpm", min: 30, max: 200, step: 1, initial: 75, ticks: [30, 60, 90, 120, 150, 180, 200], limits: [20, 250] }] },
  { id: "spo2", title: "Saturação de oxigênio (SpO₂)", short: "SpO₂", icon: "lungs", color: "#5881C6", darkColor: "#95AEDC", unit: "%",
    fields: [{ key: "spo2", label: "SpO₂", unit: "%", min: 60, max: 100, step: 1, initial: 98, ticks: [60, 80, 100], limits: [50, 100] }] },
  { id: "temperature", title: "Temperatura", short: "Temperatura", icon: "thermometer", color: "#C4833F", darkColor: "#DAAD7C", unit: "°C",
    fields: [{ key: "temperature", label: "Temperatura", unit: "°C", min: 34, max: 42, step: 0.1, initial: 36.5, decimals: 1, ticks: [34, 36, 38, 40, 42], limits: [30, 45] }] },
  { id: "weight", title: "Peso", short: "Peso", icon: "scale-bathroom", color: "#7D62B4", darkColor: "#B3A3DB", unit: "kg",
    fields: [{ key: "weight", label: "Peso", unit: "kg", min: 30, max: 250, step: 0.1, initial: 70, decimals: 1, ticks: [30, 70, 110, 150, 190, 250], limits: [1, 400] }] },
  { id: "waist", title: "Circunferência abdominal", short: "Abdômen", icon: "tape-measure", color: "#36A089", darkColor: "#78CCB6", unit: "cm",
    fields: [{ key: "waist", label: "Circunferência", unit: "cm", min: 50, max: 180, step: 0.5, initial: 90, decimals: 1, ticks: [50, 80, 110, 140, 180], limits: [20, 250] }] },
  { id: "glucose", title: "Glicemia", short: "Glicemia", icon: "water-outline", color: "#2E987E", darkColor: "#72CAA9", unit: "mg/dL",
    fields: [{ key: "glucose", label: "Glicemia", unit: "mg/dL", min: 40, max: 400, step: 1, initial: 100, ticks: [40, 100, 160, 220, 280, 340, 400], limits: [10, 900] }] }
];

export const MEASUREMENT_CONTEXTS = [
  { id: "rest", label: "Em repouso", icon: "bed-outline", color: "#3D8B7C" },
  { id: "post_exercise", label: "Pós treino", icon: "run", color: "#C4833F" },
  { id: "after_medication", label: "Após medicação", icon: "pill", color: "#7D62B4" },
  { id: "during_symptoms", label: "Durante sintomas", icon: "emoticon-sick-outline", color: "#C36F7B" },
  { id: "fasting", label: "Em jejum", icon: "food-off-outline", color: "#AA7C35" },
  { id: "after_meal", label: "Após refeição", icon: "silverware-fork-knife", color: "#498DB4" },
  { id: "other", label: "Outro", icon: "dots-horizontal", color: "#73857F" }
];

export const PERIODS = [["7D", 7], ["30D", 30], ["3M", 90], ["1A", 365], ["Tudo", 0]];

export const vitalType = id => VITAL_TYPES.find(type => type.id === id);
export const contextOf = id => MEASUREMENT_CONTEXTS.find(context => context.id === id);

const decimal = (value, decimals) => decimals ? Number(value).toFixed(decimals).replace(".", ",") : String(Math.round(value));

export function clampStep(value, field) {
  const stepped = Math.round(value / field.step) * field.step;
  return Number(Math.min(field.max, Math.max(field.min, stepped)).toFixed(field.decimals || 0));
}

// Reads the value of one type from a record; legacy "120/80" strings count as pressure.
export function recordValue(record, type) {
  if (type.id === "bloodPressure") {
    if (Number.isFinite(record.systolic) && Number.isFinite(record.diastolic)) return { systolic: record.systolic, diastolic: record.diastolic };
    const match = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(String(record.bloodPressure || ""));
    return match ? { systolic: Number(match[1]), diastolic: Number(match[2]) } : null;
  }
  const key = type.fields[0].key;
  return Number.isFinite(record[key]) ? { [key]: record[key] } : null;
}

export function formatVital(value, type) {
  if (!value) return null;
  if (type.id === "bloodPressure") return `${value.systolic}/${value.diastolic}`;
  const field = type.fields[0];
  return decimal(value[field.key], field.decimals);
}

export function vitalHistory(records, type, days = 0, now = Date.now()) {
  return records
    .map(record => ({ record, value: recordValue(record, type), time: Date.parse(record.measuredAt) }))
    .filter(item => item.value && Number.isFinite(item.time) && item.time <= now + 60000 && (!days || item.time >= now - days * 86400000))
    .sort((a, b) => b.time - a.time);
}

// Check typed values before sending. Mirrors the API, which validates again.
export function validateVitalForm(type, values) {
  for (const field of type.fields) {
    const value = Number(String(values[field.key] ?? "").replace(",", "."));
    if (!Number.isFinite(value)) return `Informe ${field.label.toLowerCase()}.`;
    if (value < field.limits[0] || value > field.limits[1]) return `${field.label}: use um valor entre ${field.limits[0]} e ${field.limits[1]} ${field.unit}.`;
  }
  if (type.id === "bloodPressure" && Number(values.systolic) <= Number(values.diastolic)) return "A sistólica deve ser maior que a diastólica.";
  return "";
}

export function vitalSummaryLines(record) {
  return VITAL_TYPES.map(type => {
    const value = recordValue(record, type);
    return value ? `${type.title}: ${formatVital(value, type)} ${type.unit}` : null;
  }).filter(Boolean);
}

// "16/12/2026" + "21:22" -> Date, refusing impossible or future times.
export function parseMeasuredAt(date, time, now = new Date()) {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(date).trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(time).trim());
  if (!d || !t) throw new Error("Use data dd/mm/aaaa e horário hh:mm.");
  const result = new Date(Number(d[3]), Number(d[2]) - 1, Number(d[1]), Number(t[1]), Number(t[2]));
  if (result.getDate() !== Number(d[1]) || result.getMonth() !== Number(d[2]) - 1 || Number(t[1]) > 23) throw new Error("Confira a data e o horário.");
  if (result.getTime() > now.getTime() + 60000) throw new Error("O horário da medição não pode estar no futuro.");
  return result;
}

export function measuredAtLabel(date, now = new Date()) {
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (sameDay) return `Hoje • ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Ontem • ${time}`;
  return `${date.toLocaleDateString("pt-BR")} • ${time}`;
}
