// A vital sign attached to the AI chat: what the person is asking about.
import { VITAL_TYPES, formatVital, vitalHistory } from "./vitalTypes.js";

export function vitalAttachment(type, history, limit = 5) {
  const latest = history[0];
  if (!latest) return null;
  const recent = history.slice(0, limit).map(item => ({ time: item.time, text: formatVital(item.value, type) }));
  const series = history.slice(0, 8).map(item => item.value[type.fields[0].key] ?? item.value.systolic).filter(Number.isFinite).reverse();
  return { typeId: type.id, title: type.title, short: type.short, unit: type.unit, value: formatVital(latest.value, type), time: latest.time, recent, series };
}

export function attachmentsFromRecords(records, now = Date.now()) {
  return VITAL_TYPES.map(type => vitalAttachment(type, vitalHistory(records || [], type, 0, now))).filter(Boolean);
}

const day = ms => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

// Text added to the analysis request so the AI sees the measurements.
export function vitalPrompt(vital) {
  if (!vital) return "";
  const list = (vital.recent || []).map(item => `${item.text} (${day(item.time)})`).join("; ");
  return `Sinal vital em foco: ${vital.title}, último valor ${vital.value} ${vital.unit}, medido em ${day(vital.time)}. Últimas medições: ${list}.`;
}
