// Helpers for the care forms: dates typed as DD/MM/AAAA, times as HH:MM, and quick
// shortcuts ("hoje", "em 6 meses") so nobody has to type a full date on a phone.
import { addToIso } from "./vaccination.js";
import { displayDate, inputDate, localDate } from "./careRecords.js";

export function maskDate(text) {
  const digits = String(text || "").replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}
export function maskTime(text) {
  const digits = String(text || "").replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = value => TIME.test(String(value));
export const timeList = text => String(text || "").split(/[,;\s]+/).filter(Boolean);
// Adds or removes one time from "08:00, 20:00", keeping the list sorted.
export function toggleTime(text, time) {
  const list = timeList(text);
  const next = list.includes(time) ? list.filter(item => item !== time) : [...list, time];
  return [...new Set(next)].sort().join(", ");
}

export const todayDisplay = () => displayDate(localDate());

// "03/10/2026" plus 6 months, as text. Falls back to today when the field is empty or invalid.
export function shiftDisplayDate(text, shift) {
  let base = localDate();
  try { base = inputDate(text || "") || base; } catch { /* a half-typed date: count from today */ }
  return displayDate(addToIso(base, shift));
}

export const NEXT_DOSE_SHIFTS = [
  { id: "1m", label: "em 1 mês", shift: { months: 1 } },
  { id: "2m", label: "em 2 meses", shift: { months: 2 } },
  { id: "6m", label: "em 6 meses", shift: { months: 6 } },
  { id: "1y", label: "em 1 ano", shift: { years: 1 } },
  { id: "10y", label: "em 10 anos", shift: { years: 10 } }
];
export const QUICK_TIMES = ["06:00", "08:00", "12:00", "14:00", "18:00", "20:00", "22:00"];
export const SPECIALTIES = ["Clínico geral", "Cardiologia", "Dermatologia", "Endocrinologia", "Ginecologia", "Ortopedia", "Pediatria", "Oftalmologia", "Odontologia", "Psicologia"];
export const REACTIONS = ["Urticária", "Coceira", "Inchaço", "Falta de ar", "Vômito", "Manchas na pele"];
export const SEVERITIES = ["Leve", "Moderada", "Grave"];
export const VACCINE_DOSES = ["1ª dose", "2ª dose", "3ª dose", "Reforço", "Dose única"];

// Adds a phrase to a free text ("Urticária, Coceira") or removes it if already there.
export function toggleListText(text, item) {
  const parts = String(text || "").split(",").map(part => part.trim()).filter(Boolean);
  return (parts.includes(item) ? parts.filter(part => part !== item) : [...parts, item]).join(", ");
}
