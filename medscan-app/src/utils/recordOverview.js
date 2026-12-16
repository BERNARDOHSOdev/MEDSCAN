// Data for the redesigned Prontuário: the summary card at the top and one
// timeline with every kind of record. Pure functions so they can be tested.
import { groupAnalyses } from "./analysisGroups.js";
import { VITAL_TYPES, formatVital, vitalHistory } from "./vitalTypes.js";
import { vaccineOverview } from "./vaccination.js";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTH_NAMES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const pad = value => String(value).padStart(2, "0");
const dayOf = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayToTime = (day, time = "12:00") => new Date(`${day}T${time}:00`).getTime();
const shortDate = time => { const d = new Date(time); return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ""}`; };
const hour = time => { const d = new Date(time); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const number = value => Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const STATUS = { scheduled: "marcada", completed: "realizada", cancelled: "cancelada" };

export const TIMELINE_KINDS = {
  report: { label: "Relatos", hidden: "Relato para a IA" },
  lab: { label: "Exames", hidden: "Resultado de exame" },
  symptom: { label: "Sintomas", hidden: "Registro de sintoma" },
  medication: { label: "Remédios", hidden: "Medicamento" },
  allergy: { label: "Alergias", hidden: "Alergia" },
  vaccine: { label: "Vacinas", hidden: "Vacina" },
  appointment: { label: "Consultas", hidden: "Consulta" },
  vital: { label: "Medições", hidden: "Medição" },
  cycle: { label: "Ciclo", hidden: "Ciclo menstrual" }
};

// Summary of what a doctor asks first.
export function recordSummary({ care = [], vitals = [], today = dayOf(new Date()) }) {
  const active = care.filter(item => !item.archived);
  const allergies = active.filter(item => item.kind === "allergy" && item.status === "active").map(item => item.name);
  const medications = active.filter(item => item.kind === "medication" && item.status === "active" && (!item.endDate || item.endDate >= today))
    .map(item => ({ name: item.name, dose: item.dose || "", times: item.times || [] }));
  const latestVitals = ["bloodPressure", "weight", "glucose", "heartRate", "spo2", "temperature", "waist"].map(id => {
    const type = VITAL_TYPES.find(item => item.id === id);
    const [latest, previous] = vitalHistory(vitals, type);
    if (!latest) return null;
    const key = type.fields[0].key;
    const change = previous && id !== "bloodPressure" ? Number((latest.value[key] - previous.value[key]).toFixed(1)) : null;
    return { id, short: type.short, unit: type.unit, value: formatVital(latest.value, type), previous: previous ? formatVital(previous.value, type) : null, change, at: latest.time, context: latest.record.context || null };
  }).filter(Boolean).slice(0, 3);
  const next = active.filter(item => item.kind === "appointment" && item.status === "scheduled" && item.date && item.date >= today)
    .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))[0] || null;
  const questions = next?.questions ? next.questions.split("\n").map(line => line.trim()).filter(Boolean).length : 0;
  const attention = vaccineOverview(active, today).attention;
  return {
    allergies, medications, vitals: latestVitals,
    // The vaccine that is late or close, if any.
    vaccine: attention ? { id: attention.record._id, name: attention.record.name, label: attention.status.label, tone: attention.status.tone, due: attention.status.due } : null,
    nextAppointment: next ? { id: next._id, name: next.name, date: next.date, time: next.time || "", professional: next.professional || "", location: next.location || "", questions, daysAway: Math.round((dayToTime(next.date) - dayToTime(today)) / 86400000) } : null,
    empty: !allergies.length && !medications.length && !latestVitals.length && !next && !attention
  };
}

// One list with every record, newest first. Each item says where tapping it goes.
export function recordTimeline({ analyses = [], labs = [], labGroups = [], symptoms = [], symptomTrends = [], care = [], vitals = [], cycle = [], personId = "self" }) {
  const items = [];
  for (const group of groupAnalyses(analyses)) {
    const item = group.latest, time = Date.parse(item.createdAt);
    const image = item.type !== "symptoms";
    items.push({ id: `analysis:${group.id}`, kind: "report", time, title: item.possibleCondition || (image ? "Imagem enviada" : "Relato registrado"), hiddenTitle: image ? "Imagem de exame" : "Relato para a IA",
      subtitle: `${shortDate(time)} · ${image ? "imagem enviada" : "orientação da IA"}${group.versions.length > 1 ? ` · ${group.versions.length} versões` : ""}`,
      tag: image ? { text: "Lançar valores do laudo", tone: "blue", target: { screen: "LabResults", params: { personId } } } : null,
      target: { screen: "Result", params: { analysis: item, caseVersions: group.versions } } });
  }
  const latestLab = Object.fromEntries(labGroups.map(group => [String(group.latest?._id), group]));
  for (const lab of labs) {
    const time = dayToTime(lab.date), group = latestLab[String(lab._id)];
    const change = group?.change ? `${group.change > 0 ? "↑" : "↓"} ${number(Math.abs(group.change))} desde ${shortDate(dayToTime(group.previous.date))}` : null;
    items.push({ id: `lab:${lab._id}`, kind: "lab", time, title: lab.name, hiddenTitle: "Resultado de exame", subtitle: [shortDate(time), lab.lab].filter(Boolean).join(" · "), value: `${number(lab.value)}${lab.unit === "%" ? "%" : ""}`, unit: lab.unit === "%" ? "" : lab.unit,
      tag: change ? { text: change, tone: "blue" } : null, target: { screen: "LabResults", params: { personId, exam: lab.key } } });
  }
  const latestSymptom = Object.fromEntries(symptomTrends.map(trend => [String(trend.latest?._id), trend]));
  const TREND = { better: ["Melhorou", "green"], worse: ["Piorou", "amber"], same: ["Igual", "gray"] };
  for (const log of symptoms) {
    const time = Date.parse(log.recordedAt), trend = latestSymptom[String(log._id)];
    const tag = trend?.trend && TREND[trend.trend] ? { text: trend.previous ? `${TREND[trend.trend][0]} ${trend.previous.intensity} → ${trend.latest.intensity}` : TREND[trend.trend][0], tone: TREND[trend.trend][1] } : null;
    items.push({ id: `symptom:${log._id}`, kind: "symptom", time, title: log.symptom, hiddenTitle: "Registro de sintoma", subtitle: `${shortDate(time)} · ${hour(time)}`, value: `${log.intensity}/10`, tag, target: { screen: "SymptomDiary", params: { personId, symptom: log.key } } });
  }
  const ROUTES = { medication: "Medications", allergy: "Allergies", vaccine: "Vaccination", appointment: "Appointments" };
  for (const record of care) {
    if (record.archived) continue;
    const target = { screen: ROUTES[record.kind], params: { section: record.kind, personId, revision: Date.now(), openRecordId: record._id } };
    if (record.kind === "medication") {
      const time = record.startDate ? dayToTime(record.startDate) : Date.parse(record.createdAt);
      items.push({ id: `care:${record._id}`, kind: "medication", time, title: `${record.status === "paused" ? "Pausou" : "Começou"} ${record.name}${record.dose ? ` ${record.dose}` : ""}`, hiddenTitle: "Medicamento", subtitle: `${shortDate(time)}${record.times?.length ? ` · ${record.times.join(", ")}` : ""}`, target });
    } else if (record.kind === "allergy") {
      const time = Date.parse(record.createdAt);
      items.push({ id: `care:${record._id}`, kind: "allergy", time, title: `Alergia: ${record.name}`, hiddenTitle: "Alergia", subtitle: [shortDate(time), record.reaction].filter(Boolean).join(" · "), target });
    } else if (record.kind === "vaccine") {
      const time = record.date ? dayToTime(record.date) : Date.parse(record.createdAt);
      items.push({ id: `care:${record._id}`, kind: "vaccine", time, title: record.name, hiddenTitle: "Vacina", subtitle: [shortDate(time), record.location, record.status === "planned" ? "prevista" : null].filter(Boolean).join(" · "),
        tag: record.nextDate ? { text: `Próxima dose ${shortDate(dayToTime(record.nextDate))}`, tone: "green" } : null, target });
    } else if (record.kind === "appointment" && record.date) {
      const time = dayToTime(record.date, record.time || "12:00");
      items.push({ id: `care:${record._id}`, kind: "appointment", time, title: [record.name, record.professional].filter(Boolean).join(" · "), hiddenTitle: "Consulta", subtitle: `${shortDate(time)}${record.time ? ` · ${record.time}` : ""} · ${STATUS[record.status] || "marcada"}`, target });
    }
  }
  for (const record of vitals) {
    const time = Date.parse(record.measuredAt);
    const present = VITAL_TYPES.map(type => ({ type, value: vitalHistory([record], type)[0]?.value })).filter(item => item.value);
    if (!present.length || !Number.isFinite(time)) continue;
    items.push({ id: `vital:${record._id}`, kind: "vital", time, title: present.map(item => item.type.short).join(", "), hiddenTitle: "Medição", subtitle: `${shortDate(time)} · ${hour(time)}`,
      value: formatVital(present[0].value, present[0].type), unit: present[0].type.unit, target: { screen: "Vitals", params: { personId, type: present.length === 1 ? present[0].type.id : undefined } } });
  }
  for (const entry of cycle) {
    const time = dayToTime(entry.startDate);
    items.push({ id: `cycle:${entry._id}`, kind: "cycle", time, title: "Início da menstruação", hiddenTitle: "Ciclo menstrual", subtitle: `${shortDate(time)}${entry.endDate ? ` até ${shortDate(dayToTime(entry.endDate))}` : ""}`, target: { screen: "Cycle", params: { personId } } });
  }
  return items.filter(item => Number.isFinite(item.time)).sort((a, b) => b.time - a.time || a.id.localeCompare(b.id));
}

// Month sections for the list: [{ title: "Dezembro 2026", items: [...] }].
export function byMonth(items) {
  const sections = [];
  for (const item of items) {
    const date = new Date(item.time), title = `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
    if (sections.at(-1)?.title !== title) sections.push({ title, items: [] });
    sections.at(-1).items.push(item);
  }
  return sections;
}

export function filterTimeline(items, kind, query) {
  const text = String(query || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  return items.filter(item => (kind === "all" || item.kind === kind) && (!text || `${item.title} ${TIMELINE_KINDS[item.kind].label}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(text)));
}
