// Small, pure helpers for the Início screen. Everything here works only on the
// person's own records: no sample or demo values are ever produced.

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DAY = 86400000;

const noon = value => {
  const [year, month, day] = String(value).split("-").map(Number);
  return new Date(year, month - 1, day, 12).getTime();
};

// Whole calendar days from `today` to `date` (both YYYY-MM-DD).
export function daysUntil(date, today) {
  return Math.round((noon(date) - noon(today)) / DAY);
}

export function dayAndMonth(date) {
  const [, month, day] = String(date).split("-").map(Number);
  return { day: String(day), month: MONTHS[month - 1] || "" };
}

export function inDays(days) {
  if (days <= 0) return "hoje";
  if (days === 1) return "amanhã";
  return `em ${days} dias`;
}

// "há 3 dias", "hoje", "ontem" for the time of the last measurement.
export function measuredAgo(time, now = Date.now()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.ceil((start.getTime() - time) / DAY));
  if (days === 0) return "hoje";
  if (days === 1) return "ontem";
  return `há ${days} dias`;
}

// Oldest to newest values for a sparkline, at most `limit` points.
export function sparkValues(history, key, limit = 8) {
  return history.slice(0, limit).map(item => item.value[key]).filter(Number.isFinite).reverse();
}

// "↓ 0,8 kg" against the previous record. Blood pressure has two numbers, so it
// gets no change; equal values get none either.
export function vitalChange(history, type) {
  if (type.id === "bloodPressure" || history.length < 2) return null;
  const { key } = type.fields[0];
  const change = Number((history[0].value[key] - history[1].value[key]).toFixed(1));
  return change ? `${change > 0 ? "↑" : "↓"} ${String(Math.abs(change)).replace(".", ",")} ${type.unit}` : null;
}

// Maps values to "x,y" points inside a width x height box (with a small margin).
export function sparkPoints(values, width, height, margin = 4) {
  if (values.length < 2 || width <= 0) return [];
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  return values.map((value, index) => ({
    x: margin + index * (width - margin * 2) / (values.length - 1),
    y: max === min ? height / 2 : margin + (1 - (value - min) / span) * (height - margin * 2)
  }));
}

export function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return "Bom dia,";
  if (hour >= 12 && hour < 18) return "Boa tarde,";
  return "Boa noite,";
}

// First and last name for the greeting ("Ana Souza Lima" -> "Ana Lima").
export function shortName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(" ");
  return `${parts[0]} ${parts[parts.length - 1]}`;
}
