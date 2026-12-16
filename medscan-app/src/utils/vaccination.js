// Vaccine card logic: status of each dose, what is coming up, and the national
// calendar suggestions for the person's age. Pure functions so they can be tested.
//
// The calendar below follows the "Calendário Nacional de Vacinação 2026" for
// adolescents/young people (10 to 24 years) and adults (25 to 59 years), read on
// 2026-12-16 at
// https://www.gov.br/saude/pt-br/vacinacao/calendario-tecnico/calendario-tecnico-nacional-de-vacinacao-adolescentes-jovens
// https://www.gov.br/saude/pt-br/vacinacao/calendario-tecnico/calendario-tecnico-nacional-de-vacinacao-adulto
// It is orientation only and should be reviewed by a health professional before
// the app is offered to the public. Children and people over 59 depend on more
// information (birth date, risk group), so they are sent to the official page.

const DAY = 86400000;
export const SOON_DAYS = 30;
export const CALENDAR_URL = "https://www.gov.br/saude/pt-br/vacinacao/calendario";
export const CALENDAR_DISCLAIMER = "Sugestão baseada no calendário nacional do Ministério da Saúde. Confira na sua carteirinha e no posto de saúde, que decidem o que você precisa tomar.";

export const norm = value => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const dateMs = iso => new Date(`${iso}T12:00:00`).getTime();
const pad = value => String(value).padStart(2, "0");
const toIso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const daysBetween = (from, to) => Math.round((dateMs(to) - dateMs(from)) / DAY);

// Adds days, months and years without overflowing the month (31 Jan + 1 month = 28/29 Feb).
export function addToIso(iso, { days = 0, months = 0, years = 0 } = {}) {
  const date = new Date(`${iso}T12:00:00`);
  const day = date.getDate();
  date.setDate(1);
  date.setFullYear(date.getFullYear() + years);
  date.setMonth(date.getMonth() + months);
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  date.setDate(date.getDate() + days);
  return toIso(date);
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const shortDay = iso => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };

// Status of one registered vaccine. "late" and "soon" come from the next dose date
// (or from the planned date); a dose with no next date is simply "done".
export function vaccineStatus(record, today) {
  const due = record.nextDate || (record.status === "planned" ? record.date : "");
  if (!due) return { id: record.status === "planned" ? "unscheduled" : "done", label: record.status === "planned" ? "Sem data" : "Sem próxima dose", tone: "gray", due: "", days: null };
  const days = daysBetween(today, due);
  if (days < 0) return { id: "late", label: `Atrasada há ${plural(-days, "dia", "dias")}`, tone: "red", due, days };
  if (days <= SOON_DAYS) return { id: "soon", label: days === 0 ? "É hoje" : days === 1 ? "É amanhã" : `Em ${days} dias`, tone: "amber", due, days };
  return { id: "ok", label: "Em dia", tone: "green", due, days };
}

// Summary of the card: doses received and the doses still to come, late ones first.
export function vaccineOverview(records, today) {
  const vaccines = records.filter(item => item.kind === "vaccine" && !item.archived);
  const received = vaccines.filter(item => item.status === "administered");
  // A next dose counts as taken once a later dose of the same vaccine was registered.
  const superseded = record => received.some(other => other !== record && norm(other.name) === norm(record.name) && other.date && record.date && other.date > record.date);
  const pending = vaccines
    .filter(item => (item.status === "planned" || item.nextDate) && !superseded(item))
    .map(record => ({ record, status: vaccineStatus(record, today) }))
    .filter(item => item.status.due)
    .sort((a, b) => a.status.due.localeCompare(b.status.due));
  return {
    received: received.length,
    pending,
    late: pending.filter(item => item.status.id === "late"),
    soon: pending.filter(item => item.status.id === "soon"),
    // What to show first: the most overdue, otherwise the closest.
    attention: pending.find(item => item.status.id === "late") || pending.find(item => item.status.id === "soon") || null
  };
}

const ENTRIES = [
  { key: "hepatiteB", formName: "Hepatite B", name: "Hepatite B", match: /hepatite\s*b|\bhb\b/, min: 10, max: 59, doses: () => 3, note: () => "3 doses para quem não tem o esquema completo." },
  { key: "dt", formName: "dT (dupla adulto)", name: "dT (dupla adulto, difteria e tétano)", match: /\bdt\b|dupla adulto|dupla bacteriana|dtpa|tdap|difteria|tetano/, min: 10, max: 59, everyYears: 10, note: () => "Reforço a cada 10 anos depois do esquema básico de 3 doses." },
  { key: "febreAmarela", formName: "Febre amarela", name: "Febre amarela", match: /febre amarela/, min: 10, max: 59, doses: () => 1, note: () => "1 dose para quem não tem histórico de vacina." },
  { key: "triplice", formName: "Tríplice viral", name: "Tríplice viral (sarampo, caxumba e rubéola)", match: /triplice viral|\bscr\b|sarampo|caxumba|rubeola/, min: 10, max: 59, doses: age => age <= 29 ? 2 : 1, note: age => age <= 29 ? "2 doses até 29 anos, para quem não tem o esquema completo." : "1 dose de 30 a 59 anos, para quem não tem histórico." },
  { key: "hpv", formName: "HPV", name: "HPV", match: /hpv|papilomavirus/, min: 9, max: 19, doses: () => 1, note: age => age <= 14 ? "Dose única de 9 a 14 anos." : "De 15 a 19 anos, a vacinação de resgate depende da organização do seu estado." },
  { key: "meningo", formName: "Meningocócica ACWY", name: "Meningocócica ACWY", match: /meningo|men\s*acwy|\bacwy\b/, min: 11, max: 14, doses: () => 1, note: () => "1 dose de 11 a 14 anos." }
];
export const CALENDAR_MIN_AGE = 9;
export const CALENDAR_MAX_AGE = 59;
export const COMMON_VACCINE_NAMES = ["Hepatite B", "dT (dupla adulto)", "Febre amarela", "Tríplice viral", "HPV", "Meningocócica ACWY", "Influenza (gripe)", "Covid-19"];

// Suggestions for the age, each one compared with what is already registered.
export function vaccineCalendar(age, records, today) {
  if (!Number.isInteger(age)) return { covered: false, reason: "unknown-age", items: [] };
  if (age < CALENDAR_MIN_AGE || age > CALENDAR_MAX_AGE) return { covered: false, reason: age < CALENDAR_MIN_AGE ? "child" : "senior", items: [] };
  const received = records.filter(item => item.kind === "vaccine" && !item.archived && item.status === "administered");
  const items = ENTRIES.filter(entry => age >= entry.min && age <= entry.max).map(entry => {
    const matches = received.filter(item => entry.match.test(norm(item.name)));
    const last = matches.map(item => item.date).filter(Boolean).sort().at(-1) || "";
    const base = { key: entry.key, formName: entry.formName, name: entry.name, note: entry.note(age), count: matches.length, last };
    if (entry.everyYears) {
      if (!matches.length) return { ...base, status: "missing", tone: "gray", detail: "Não encontrei na sua carteira." };
      if (!last) return { ...base, status: "done", tone: "green", detail: "Registrada, sem data." };
      const due = addToIso(last, { years: entry.everyYears });
      const days = daysBetween(today, due);
      const detail = `Última dose em ${shortDay(last)}. Próximo reforço em ${shortDay(due)}.`;
      return days < 0 ? { ...base, due, status: "late", tone: "red", detail } : days <= SOON_DAYS * 3 ? { ...base, due, status: "soon", tone: "amber", detail } : { ...base, due, status: "ok", tone: "green", detail };
    }
    const needed = entry.doses(age);
    if (matches.length >= needed) return { ...base, needed, status: "complete", tone: "green", detail: needed === 1 ? "Dose registrada." : `${matches.length} doses registradas.` };
    if (matches.length) return { ...base, needed, status: "partial", tone: "amber", detail: `${matches.length} de ${needed} doses registradas.` };
    return { ...base, needed, status: "missing", tone: "gray", detail: "Não encontrei na sua carteira." };
  });
  return { covered: true, reason: "", items };
}
