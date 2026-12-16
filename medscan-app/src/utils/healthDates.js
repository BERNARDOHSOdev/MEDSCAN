// Calendar helpers for the diaries. Days are "YYYY-MM-DD" strings in the
// device's own time zone, which is what the API stores for calendar dates.
const pad = value => String(value).padStart(2, "0");
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function isoDay(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayToDate(day) {
  const [year, month, date] = String(day).split("-").map(Number);
  return new Date(year, month - 1, date);
}

export function addDays(day, amount) {
  const date = dayToDate(day);
  date.setDate(date.getDate() + amount);
  return isoDay(date);
}

export function daysBetween(from, to) {
  return Math.round((dayToDate(to) - dayToDate(from)) / 86400000);
}

// "16/12/2026" -> "2026-12-16". Throws a message the form can show.
export function parseBrDate(text) {
  const match = String(text || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) throw new Error("Use a data no formato dia/mês/ano, como 16/12/2026.");
  const [, d, m, y] = match.map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) throw new Error("Essa data não existe. Confira o dia e o mês.");
  return isoDay(date);
}

export const brDate = day => { const [y, m, d] = String(day).split("-"); return `${d}/${m}/${y}`; };
export const shortDay = day => { const date = dayToDate(day); return `${date.getDate()} ${MONTHS[date.getMonth()]}`; };
export const longDay = day => { const date = dayToDate(day); return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`; };
export const dateTimeLabel = value => new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).replace(".", "");
export const relativeDays = days => days === 0 ? "hoje" : days === 1 ? "amanhã" : days === -1 ? "ontem" : days > 0 ? `em ${days} dias` : `há ${-days} dias`;

// Month grid starting on Sunday, with leading/trailing days from the
// neighbouring months so every week has seven cells.
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    return { day: isoDay(date), inMonth: date.getMonth() === month, date: date.getDate() };
  }).filter((cell, index, cells) => index < 35 || cells.slice(35).some(item => item.inMonth));
}

export const MONTH_NAMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
