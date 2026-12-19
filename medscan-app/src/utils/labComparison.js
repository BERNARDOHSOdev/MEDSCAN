import { formatNumber, referenceLabel } from "./labCatalog.js";

// Where a value sits against the range printed on its own report.
export function rangeStatus(value, min, max) {
  if (min == null && max == null) return null;
  if (max != null && value > max) return "above";
  if (min != null && value < min) return "below";
  return "inside";
}
const STATUS_LABEL = { above: "acima da referência", below: "abaixo da referência", inside: "dentro da referência" };
export const statusLabel = status => STATUS_LABEL[status] || "";

// Same grouping the API returns for /health/labs, used by the demo example so it
// goes through exactly the same screen without touching the account.
export function labGroups(results) {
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

// "Before and now" for one exam: the previous and the latest result, each
// against its own report range, and one plain sentence of what changed. It
// describes numbers only; interpreting them is the health professional's job.
export function compareTwo(group) {
  if (!group?.previous || group.change == null) return null;
  const { previous, latest, change, changePercent, unit } = group;
  const before = rangeStatus(previous.value, previous.referenceMin, previous.referenceMax);
  const now = rangeStatus(latest.value, latest.referenceMin, latest.referenceMax);
  const amount = `${formatNumber(Math.abs(change))}${unit ? ` ${unit}` : ""}${changePercent != null ? ` (${formatNumber(Math.abs(changePercent))}%)` : ""}`;
  let sentence = change === 0 ? "Ficou igual ao exame anterior" : `${change > 0 ? "Subiu" : "Caiu"} ${amount}`;
  let crossed = null;
  if (before && now && before !== now) {
    crossed = now === "inside" ? "back" : "left";
    sentence += now === "inside" ? " e passou a ficar dentro da referência do laudo" : ` e passou a ficar ${statusLabel(now)} do laudo`;
  } else if (now && now !== "inside") sentence += `, ainda ${statusLabel(now)} do laudo`;
  return { before: { ...previous, status: before }, now: { ...latest, status: now }, change, sentence: `${sentence}.`, crossed, reference: referenceLabel(latest.referenceMin, latest.referenceMax) };
}

// Every exam that has a previous result, the ones that crossed the reference
// first, then by size of the change.
export function changesSummary(groups) {
  return groups.map(group => ({ group, comparison: compareTwo(group) })).filter(item => item.comparison)
    .sort((a, b) => Number(Boolean(b.comparison.crossed)) - Number(Boolean(a.comparison.crossed)) || Math.abs(b.group.changePercent || 0) - Math.abs(a.group.changePercent || 0));
}

// Fictional results for the demo. They live only in the app's memory: nothing
// is sent to the server or saved to the account.
const DEMO = [
  ["ldl", "Colesterol LDL", "mg/dL", null, 130, [["2025-11-18", 148], ["2026-06-10", 162], ["2026-12-05", 118]]],
  ["colesterol total", "Colesterol total", "mg/dL", null, 190, [["2026-06-10", 238], ["2026-12-05", 196]]],
  ["hdl", "Colesterol HDL", "mg/dL", 40, null, [["2026-06-10", 42], ["2026-12-05", 48]]],
  ["triglicerideos", "Triglicerídeos", "mg/dL", null, 150, [["2026-06-10", 180], ["2026-12-05", 142]]],
  ["glicose em jejum", "Glicose em jejum", "mg/dL", 70, 99, [["2026-06-10", 96], ["2026-12-05", 104]]],
  ["tsh", "TSH", "µUI/mL", 0.4, 4.5, [["2026-06-10", 2.1], ["2026-12-05", 2.1]]]
];
export const DEMO_RECORDS = DEMO.flatMap(([key, name, unit, referenceMin, referenceMax, points]) => points.map(([date, value], index) => ({ _id: `demo-${key}-${index}`, key, name, unit, referenceMin, referenceMax, date, value, lab: "Laboratório Exemplo", notes: "", demo: true })))
  .sort((a, b) => b.date.localeCompare(a.date));
export const demoLabData = () => ({ records: DEMO_RECORDS, summary: { groups: labGroups(DEMO_RECORDS) }, demo: true });
