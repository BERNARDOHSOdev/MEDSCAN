import { addDays } from "./healthDates.js";

export const FLOWS = [
  { id: "spotting", label: "Escape", drops: 1 },
  { id: "light", label: "Leve", drops: 1 },
  { id: "medium", label: "Moderado", drops: 2 },
  { id: "heavy", label: "Intenso", drops: 3 }
];
export const CYCLE_SYMPTOMS = [
  { id: "cramps", label: "Cólica", icon: "lightning-bolt-outline" },
  { id: "headache", label: "Dor de cabeça", icon: "head-alert-outline" },
  { id: "mood", label: "Mudança de humor", icon: "emoticon-neutral-outline" },
  { id: "bloating", label: "Inchaço", icon: "balloon" },
  { id: "breast_tenderness", label: "Sensibilidade nos seios", icon: "heart-outline" },
  { id: "acne", label: "Acne", icon: "face-woman-outline" },
  { id: "fatigue", label: "Cansaço", icon: "sleep" },
  { id: "nausea", label: "Enjoo", icon: "emoticon-sick-outline" },
  { id: "back_pain", label: "Dor nas costas", icon: "human-handsdown" }
];

// What each calendar day means: a logged period, a predicted one (from the
// API's average) or the estimated fertile window. Estimates are only shown for
// the next cycle, never further ahead.
export function dayMarks(entries, summary, today) {
  const marks = {};
  for (const entry of entries) {
    const end = entry.endDate || (entry.startDate <= today && addDays(entry.startDate, 4) > today ? today : entry.startDate);
    for (let day = entry.startDate; day <= end; day = addDays(day, 1)) marks[day] = "period";
  }
  if (summary?.nextStart) {
    const length = summary.averagePeriod || 5;
    for (let index = 0; index < length; index++) { const day = addDays(summary.nextStart, index); if (!marks[day]) marks[day] = "predicted"; }
  }
  if (summary?.fertileWindow) {
    for (let day = summary.fertileWindow.start; day <= summary.fertileWindow.end; day = addDays(day, 1)) if (!marks[day]) marks[day] = "fertile";
  }
  return marks;
}
