import { test } from "node:test";
import assert from "node:assert/strict";
import { ageInMonths, bandOf, bmiBands, bmiHistory, bmiOf, bmiPerson, bmiStage, childCutoffs, gainSentence, okRange, pregnancyGain, pregnancyWeeks, readingSentence, trendSentence, waistCheck } from "./bmi.js";
import { bodyFormOf, bodyPayload } from "./bodyForm.js";
import { FEMALE, MALE } from "./bmiForAge.js";

const now = new Date(2026, 11, 22, 12).getTime(), at = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();
const adult = { id: "self", age: 42, birthDate: "", sex: "female", heightCm: 165, heightLog: [], pregnant: false };
const older = { ...adult, age: 72, sex: "male", heightCm: 168 };
const girl = { ...adult, age: 10, birthDate: "2016-12-20", heightCm: 140, heightLog: [{ cm: 140, at: at(2026, 12, 20) }] };
const label = (person, bmi) => bandOf(bmiBands(person, bmiStage(person, now), now), bmi).label;

test("adult ranges, at the edges", () => {
  for (const [bmi, expected] of [[18.4, "Baixo peso"], [18.5, "Adequado"], [24.9, "Adequado"], [25, "Sobrepeso"], [29.9, "Sobrepeso"], [30, "Obesidade grau 1"], [35, "Obesidade grau 2"], [40, "Obesidade grau 3"]]) assert.equal(label(adult, bmi), expected, String(bmi));
});
test("60 or more uses the Ministério da Saúde range, at the edges", () => {
  for (const [bmi, expected] of [[22, "Baixo peso"], [22.1, "Adequado"], [26.9, "Adequado"], [27, "Sobrepeso"]]) assert.equal(label(older, bmi), expected, String(bmi));
  assert.equal(bmiStage({ ...adult, age: 59 }, now).kind, "adult");
  assert.equal(bmiStage({ ...adult, age: 60 }, now).kind, "older");
  assert.equal(bmiStage({ ...adult, age: 20 }, now).kind, "adult");
});
test("children follow the WHO 2007 table of their month and sex", () => {
  // Values from the WHO simplified field table for girls, 10 and 11 years.
  assert.deepEqual(childCutoffs("female", 120), [12.4, 13.5, 19, 22.6, 28.4]);
  assert.deepEqual(childCutoffs("female", 132), [12.7, 13.9, 19.9, 23.7, 30.2]);
  assert.equal(FEMALE.length, 168); assert.equal(MALE.length, 168);
  for (const table of [FEMALE, MALE]) assert.ok(table.every(row => row.every((value, index) => index === 0 || value > row[index - 1])));
  assert.equal(ageInMonths(girl.birthDate, now), 120);
  for (const [bmi, expected] of [[12.3, "Magreza acentuada"], [13.4, "Magreza"], [13.5, "Adequado"], [19, "Adequado"], [19.1, "Sobrepeso"], [22.7, "Obesidade"], [28.5, "Obesidade grave"]]) assert.equal(label(girl, bmi), expected, String(bmi));
});
test("what is missing depends on the person", () => {
  assert.deepEqual(bmiStage({ ...adult, heightCm: null }, now).missing, ["height"]);
  assert.deepEqual(bmiStage({ ...adult, age: null }, now), { kind: "unknown", age: null, missing: ["birthDate"] });
  assert.deepEqual(bmiStage({ ...girl, birthDate: "", sex: "na" }, now).missing, ["birthDate", "sex"]);
  assert.deepEqual(bmiStage({ ...girl, heightLog: [{ cm: 134, at: at(2026, 3, 1) }] }, now).missing, ["height"]);
  assert.equal(bmiStage({ ...girl, birthDate: "2022-01-01" }, now).kind, "toddler");
  assert.deepEqual(bmiStage({ ...adult, pregnant: true, pregnancy: null }, now), { kind: "pregnant", age: 42, missing: ["pregnancy"] });
});
test("a child's old weights use the height of that time, or are left out", () => {
  const person = { ...girl, heightLog: [{ cm: 134, at: at(2025, 12, 20) }, ...girl.heightLog] };
  const records = [{ weight: 35.3, measuredAt: at(2026, 12, 20) }, { weight: 33, measuredAt: at(2026, 6, 25) }, { weight: 30.3, measuredAt: at(2025, 12, 20) }, { weight: 27, measuredAt: at(2024, 12, 1) }];
  assert.deepEqual(bmiHistory(records, person, bmiStage(person, now), now).map(item => item.bmi), [18, 16.8, 16.9]);
});
test("trend and reading are plain sentences", () => {
  const records = [{ weight: 71.6, measuredAt: at(2026, 12, 21) }, { weight: 75.3, measuredAt: at(2026, 7, 18) }];
  assert.equal(bmiOf(71.6, 165), 26.3);
  assert.equal(trendSentence(bmiHistory(records, adult, bmiStage(adult, now), now), now), "O IMC baixou 1,4 ponto desde julho, de 27,7 para 26,3.");
  assert.equal(trendSentence([]), "");
  const waist = [{ waist: 94, measuredAt: at(2026, 12, 1) }], stage = bmiStage(older, now), bands = bmiBands(older, stage, now);
  const check = waistCheck(older, stage, waist, 26, now);
  assert.equal(check.above, true);
  assert.match(readingSentence(bands, 26, check), /adequado, mas a cintura/);
  assert.match(readingSentence(bands, 21, check), /abaixo da faixa/);
  assert.equal(waistCheck(older, stage, waist, 36, now).status, "notUseful");
  assert.equal(waistCheck(older, stage, [{ waist: 94, measuredAt: at(2026, 1, 1) }], 26, now).status, "old");
  assert.equal(waistCheck(girl, bmiStage(girl, now), waist, 18, now), null);
});
test("pregnancy compares the gain with the next checkpoint", () => {
  const person = { ...adult, age: 29, heightCm: 162, pregnant: true, pregnancy: { startedOn: "2026-07-07", weightBefore: 61.5, multiple: false } };
  assert.equal(pregnancyWeeks(person.pregnancy, now), 24);
  const records = [{ weight: 65.7, measuredAt: at(2026, 12, 22) }, { weight: 61, measuredAt: at(2026, 6, 1) }];
  const gain = pregnancyGain(person, records, now);
  assert.equal(gain.latest.gain, 4.2); assert.equal(gain.history.length, 1); assert.deepEqual(gain.next, { week: 27, range: [3.1, 6.3] });
  assert.equal(gainSentence(gain), "Até 27 semanas, o esperado é um ganho de 3,1 a 6,3 kg. O último peso está dentro disso.");
  assert.match(gainSentence({ ...gain, latest: { gain: 2 } }), /ainda está abaixo, com 3 semanas/);
  assert.match(gainSentence({ ...gain, latest: { gain: 7 } }), /já passou/);
  assert.match(gainSentence(pregnancyGain({ ...person, pregnancy: { ...person.pregnancy, multiple: true } }, records, now)), /individual/);
  assert.equal(pregnancyGain({ ...person, age: 17 }, records, now).targets, null);
  assert.equal(pregnancyGain({ ...person, pregnancy: { ...person.pregnancy, startedOn: "2026-01-01" } }, records, now), null);
});
test("the short form sends only what was asked and changed", () => {
  const today = "2026-12-22", when = new Date(now), missing = { ...adult, heightCm: null };
  const form = values => ({ ...bodyFormOf(missing, ["height"]), ...values });
  assert.deepEqual(bodyPayload(form({ height: "1,65" }), missing, ["height"], today, when), { payload: { heightCm: 165 } });
  assert.deepEqual(bodyPayload(form({ height: "165" }), missing, ["height"], today, when), { payload: { heightCm: 165 } });
  assert.ok(bodyPayload(form({ height: "9" }), missing, ["height"], today, when).error);
  assert.deepEqual(bodyPayload(bodyFormOf(adult), adult, undefined, today, when), { payload: {} });
  assert.deepEqual(bodyPayload({ ...bodyFormOf(adult), pregnant: true, weeks: "24", weightBefore: "61,5" }, adult, undefined, today, when).payload, { pregnant: true, pregnancy: { weeks: 24, weightBefore: 61.5, multiple: false, today } });
  assert.ok(bodyPayload({ ...bodyFormOf(adult), pregnant: true, weeks: "50", weightBefore: "61,5" }, adult, undefined, today, when).error);
  assert.deepEqual(okRange(older, { kind: "older" }), [22, 27]);
  assert.equal(bmiPerson({ name: "Ana", birthDate: "1984-01-01" }).id, "self");
});
