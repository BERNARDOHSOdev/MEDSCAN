// IMC (body mass index): the right ranges for each person and what they mean
// next to the other measurements. Pure helpers, no screen code. It is a
// screening aid, never a diagnosis. Sources in docs/IMC.md.
import { FEMALE, FIRST_MONTH, LAST_MONTH, MALE } from "./bmiForAge.js";
import { ageFromBirthDate } from "./relativeForm.js";
import { vitalHistory, vitalType } from "./vitalTypes.js";

const DAY = 86400000;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
// A growing child's height is only used for weights close to it in time.
export const CHILD_HEIGHT_DAYS = 183;
export const WAIST_DAYS = 183;

export const round1 = value => Math.round(value * 10 + 1e-6) / 10;
export const comma = value => String(value).replace(".", ",");
export const oneDecimal = value => Math.abs(value).toFixed(1).replace(".", ",");
export const bmiOf = (weight, heightCm) => round1(weight / (heightCm / 100) ** 2);

export function ageInMonths(birthDate, at = Date.now()) {
  const [year, month, day] = birthDate.split("-").map(Number);
  const date = new Date(at);
  return (date.getFullYear() - year) * 12 + date.getMonth() + 1 - month - (date.getDate() < day ? 1 : 0);
}

const ageOf = (person, at) => person.birthDate ? Math.floor(ageInMonths(person.birthDate, at) / 12) : person.age ?? null;

// Which rule applies: adult, older, child (5 to 19), toddler, pregnant, or
// unknown (no age). `missing` lists what still has to be filled in.
export function bmiStage(person, at = Date.now()) {
  const age = ageOf(person, at);
  if (person.sex === "female" && person.pregnant) {
    const weeks = pregnancyWeeks(person.pregnancy, at);
    return { kind: "pregnant", age, missing: [...(person.heightCm ? [] : ["height"]), ...(weeks == null || weeks > 42 ? ["pregnancy"] : [])] };
  }
  const height = person.heightCm ? [] : ["height"];
  if (age == null) return { kind: "unknown", age, missing: ["birthDate", ...height] };
  if (age >= 60) return { kind: "older", age, missing: height };
  if (age >= 20) return { kind: "adult", age, missing: height };
  if (age < 5) return { kind: "toddler", age, missing: [] };
  // A child's height counts only while it is recent.
  const lastHeight = (person.heightLog || []).at(-1);
  const fresh = person.heightCm && lastHeight && at - Date.parse(lastHeight.at) <= CHILD_HEIGHT_DAYS * DAY;
  return { kind: "child", age, missing: [...(person.birthDate ? [] : ["birthDate"]), ...(["female", "male"].includes(person.sex) ? [] : ["sex"]), ...(fresh ? [] : ["height"])] };
}

// `below` is exclusive and compared with the IMC rounded to one decimal, the
// same number the person sees on the screen.
const ADULT = [
  { label: "Baixo peso", below: 18.5 }, { label: "Adequado", below: 25, ok: true }, { label: "Sobrepeso", below: 30 },
  { label: "Obesidade grau 1", below: 35 }, { label: "Obesidade grau 2", below: 40 }, { label: "Obesidade grau 3", below: Infinity }
];
// 60 or more: up to and including 22 is low, 27 is already overweight.
const OLDER = [{ label: "Baixo peso", below: 22.1 }, { label: "Adequado", below: 27, ok: true }, { label: "Sobrepeso", below: Infinity }];

export function childCutoffs(sex, months) {
  const table = sex === "female" ? FEMALE : MALE;
  return table[Math.min(LAST_MONTH, Math.max(FIRST_MONTH, months)) - FIRST_MONTH];
}
// Values equal to a z-score line still belong to the range closer to the middle.
function childBands(sex, months) {
  const [severe, thin, over, obese, severeObese] = childCutoffs(sex, months);
  const next = value => round1(value + 0.1);
  return [
    { label: "Magreza acentuada", below: severe }, { label: "Magreza", below: thin }, { label: "Adequado", below: next(over), ok: true },
    { label: "Sobrepeso", below: next(obese) }, { label: "Obesidade", below: next(severeObese) }, { label: "Obesidade grave", below: Infinity }
  ];
}

export function bmiBands(person, stage, at = Date.now()) {
  if (stage.kind === "adult") return ADULT;
  if (stage.kind === "older") return OLDER;
  if (stage.kind === "child" && person.birthDate && ["female", "male"].includes(person.sex)) return childBands(person.sex, ageInMonths(person.birthDate, at));
  return null;
}
export const bandOf = (bands, bmi) => bands.find(band => bmi < band.below);
export const adultLabel = bmi => bandOf(ADULT, bmi).label;

// First and last value of the adequate range, as people read it ("22 a 27").
export function okRange(person, stage, at = Date.now()) {
  if (stage.kind === "adult") return [18.5, 24.9];
  if (stage.kind === "older") return [22, 27];
  if (stage.kind === "child") { const cut = childCutoffs(person.sex, ageInMonths(person.birthDate, at)); return [cut[1], cut[2]]; }
  return null;
}

// Positions for the scale drawing: segments and the numbers under them.
export function bmiScale(person, stage, at = Date.now()) {
  const range = okRange(person, stage, at);
  if (!range) return null;
  if (stage.kind === "child") {
    const [, thin, over, obese] = childCutoffs(person.sex, ageInMonths(person.birthDate, at));
    return { min: round1(thin - 3), max: round1(obese + 5), ticks: [thin, over, obese], ok: 1 };
  }
  return stage.kind === "older" ? { min: 17, max: 35, ticks: [22, 27], ok: 1 } : { min: 15, max: 40, ticks: [18.5, 25, 30], ok: 1 };
}

// Height valid at the time of a weight. Adults use the current one; children
// need a height measured within six months of it.
function heightAt(person, stage, time) {
  if (stage.kind !== "child") return person.heightCm;
  const near = (person.heightLog || []).map(item => ({ cm: item.cm, gap: Math.abs(Date.parse(item.at) - time) })).filter(item => item.gap <= CHILD_HEIGHT_DAYS * DAY).sort((a, b) => a.gap - b.gap)[0];
  return near?.cm || null;
}

// Newest first: { time, weight, bmi }.
export function bmiHistory(records, person, stage, now = Date.now()) {
  if (!["adult", "older", "child", "unknown"].includes(stage.kind)) return [];
  return vitalHistory(records, vitalType("weight"), 0, now).map(item => {
    if (["adult", "older"].includes(stage.kind) && person.birthDate && ageInMonths(person.birthDate, item.time) < 240) return null;
    if (stage.kind === "child" && person.birthDate && ageInMonths(person.birthDate, item.time) < 60) return null;
    const height = heightAt(person, stage, item.time);
    return height ? { time: item.time, weight: item.value.weight, bmi: bmiOf(item.value.weight, height) } : null;
  }).filter(Boolean);
}

export function inPeriod(history, days, now = Date.now()) {
  return days ? history.filter(item => item.time >= now - days * DAY) : history;
}

const points = value => Math.abs(value) < 2 ? "ponto" : "pontos";
export function monthLabel(time, now = Date.now()) {
  const date = new Date(time);
  return `${MONTHS[date.getMonth()]}${date.getFullYear() === new Date(now).getFullYear() ? "" : ` de ${date.getFullYear()}`}`;
}
// One plain sentence for the chosen period, or "" with a single measurement.
export function trendSentence(history, now = Date.now()) {
  if (history.length < 2) return "";
  const last = history[0].bmi, first = history.at(-1), change = round1(last - first.bmi), since = monthLabel(first.time, now);
  if (!change) return `O IMC está igual ao de ${since}: ${oneDecimal(last)}.`;
  return `O IMC ${change < 0 ? "baixou" : "subiu"} ${oneDecimal(change)} ${points(change)} desde ${since}, de ${oneDecimal(first.bmi)} para ${oneDecimal(last)}.`;
}

// Waist against half of the height (NICE NG246). Adults only, IMC below 35,
// and only with a recent waist measurement.
export function waistCheck(person, stage, records, bmi, now = Date.now()) {
  if (!["adult", "older"].includes(stage.kind) || !person.heightCm) return null;
  const latest = vitalHistory(records, vitalType("waist"), 0, now)[0];
  if (!latest) return { status: "none" };
  if (now - latest.time > WAIST_DAYS * DAY) return { status: "old", waist: latest.value.waist, time: latest.time };
  const half = person.heightCm / 2;
  return { status: bmi >= 35 ? "notUseful" : "ok", waist: latest.value.waist, half, time: latest.time, above: latest.value.waist >= half };
}

export function readingSentence(bands, bmi, waist) {
  const band = bandOf(bands, bmi), low = !band.ok && bmi < bands.find(item => item.ok).below;
  if (low) return "O IMC está abaixo da faixa adequada. Vale contar isso na próxima consulta.";
  if (waist?.status === "notUseful") return "Com o IMC neste valor, a cintura acrescenta pouco. Vale conversar sobre isso na próxima consulta.";
  if (waist?.status !== "ok") return band.ok ? "O IMC está adequado. Com a medida da cintura, dá para enxergar melhor." : "O IMC está acima da faixa adequada. Com a medida da cintura, dá para enxergar melhor.";
  if (band.ok) return waist.above ? "O IMC está adequado, mas a cintura passa da metade da altura. Só o IMC não mostraria isso." : "O IMC está adequado e a cintura fica abaixo da metade da altura.";
  return waist.above ? "O IMC e a cintura estão acima da referência. Vale conversar sobre isso na próxima consulta." : "O IMC está acima da faixa, mas a cintura fica abaixo da metade da altura. Parte do peso pode ser músculo.";
}

// ---------- pregnancy ----------
// Total gain in kg up to 13, 27 and 40 weeks by the IMC before the pregnancy.
export const PREGNANCY_WEEKS = [13, 27, 40];
const GAIN = [
  { below: 18.5, targets: [[0.2, 1.2], [5.6, 7.2], [9.7, 12.2]] },
  { below: 25, targets: [[-1.8, 0.7], [3.1, 6.3], [8, 12]] },
  { below: 30, targets: [[-1.6, -0.05], [2.3, 3.7], [7, 9]] },
  { below: Infinity, targets: [[-1.6, -0.05], [1.1, 2.7], [5, 7.2]] }
];
const localNoon = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, 12).getTime(); };

export function pregnancyWeeks(pregnancy, at = Date.now()) {
  if (!pregnancy?.startedOn || !pregnancy.weightBefore) return null;
  return Math.max(0, Math.floor((at + DAY / 2 - localNoon(pregnancy.startedOn)) / (7 * DAY)));
}
const signed = value => `${value < 0 ? "−" : ""}${comma(Math.abs(value))}`;
export const rangeLabel = ([low, high]) => `${signed(low)} a ${signed(high)} kg`;

export function pregnancyGain(person, records, now = Date.now()) {
  const weeks = pregnancyWeeks(person.pregnancy, now);
  if (weeks == null || weeks > 42 || !person.heightCm) return null;
  const { startedOn, weightBefore, multiple } = person.pregnancy, start = localNoon(startedOn);
  const history = vitalHistory(records, vitalType("weight"), 0, now).filter(item => item.time >= start)
    .map(item => ({ time: item.time, week: (item.time - start) / (7 * DAY), weight: item.value.weight, gain: round1(item.value.weight - weightBefore) }));
  const before = bmiOf(weightBefore, person.heightCm), age = ageOf(person, now);
  // Twins and pregnant teenagers need individual guidance: no comparison.
  const individual = multiple === true || (age != null && age < 20);
  const targets = individual ? null : GAIN.find(row => before < row.below).targets;
  const index = PREGNANCY_WEEKS.findIndex(week => weeks <= week);
  const next = targets ? { week: PREGNANCY_WEEKS[index < 0 ? 2 : index], range: targets[index < 0 ? 2 : index] } : null;
  return { weeks, before, weightBefore, history, latest: history[0] || null, targets, next, individual };
}

export function gainSentence({ latest, next, weeks, individual }) {
  if (individual) return "Neste caso, o ganho de peso ideal é individual. Combine a meta com a equipe do pré-natal.";
  const goal = `Até ${next.week} semanas, o esperado é ${next.range[1] <= 0 ? "uma variação" : "um ganho"} de ${rangeLabel(next.range)}.`;
  if (!latest) return `${goal} Registre o peso de hoje para acompanhar.`;
  if (latest.gain > next.range[1]) return `${goal} O último peso já passou disso. Vale falar no pré-natal.`;
  if (latest.gain >= next.range[0]) return `${goal} O último peso está dentro disso.`;
  const left = next.week - weeks;
  return left > 0 ? `${goal} O último peso ainda está abaixo, com ${left} ${left === 1 ? "semana" : "semanas"} pela frente.` : `${goal} O último peso está abaixo disso. Vale falar no pré-natal.`;
}

// ---------- form ----------
// Account holder in the same shape as a relative.
export function bmiPerson(user = {}) {
  return { id: "self", name: user.name || "", age: user.birthDate ? ageFromBirthDate(user.birthDate) : user.age ?? null, birthDate: user.birthDate || "", sex: user.sex || "",
    heightCm: user.heightCm ?? null, heightLog: user.heightLog || [], pregnant: user.pregnant === true, pregnancy: user.pregnancy || null };
}
