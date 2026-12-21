const Analysis = require("../models/Analysis");
const CareRecord = require("../models/CareRecord");
const CycleEntry = require("../models/CycleEntry");
const ExamFile = require("../models/ExamFile");
const LabResult = require("../models/LabResult");
const Monitoring = require("../models/Monitoring");
const SymptomLog = require("../models/SymptomLog");
const { VITAL_FIELDS } = require("./vitalTypes");
const { cycleSummary, labGroups, symptomTrends, todayIso } = require("./healthLogs");

const SHARE_SECTIONS = ["allergies", "medications", "vitals", "labs", "symptoms", "vaccines", "cycle", "files"];
const DEFAULT_SHARE_SECTIONS = ["allergies", "medications", "vitals", "labs", "symptoms", "vaccines"];
const DAY = 86400000;

// Blood pressure is shown as one vital; the other fields are shown as stored.
const VITALS = [
  { key: "bloodPressure", label: "Pressão arterial", unit: "mmHg", read: record => record.systolic != null && record.diastolic != null ? { value: `${record.systolic}/${record.diastolic}`, number: record.systolic } : null },
  ...Object.entries(VITAL_FIELDS).filter(([key]) => !["systolic", "diastolic"].includes(key)).map(([key, field]) => ({ key, label: field.label, unit: field.unit, read: record => typeof record[key] === "number" ? { value: record[key], number: record[key] } : null }))
];

function latestVitals(records) {
  return VITALS.map(vital => {
    const record = records.find(item => vital.read(item));
    return record ? { key: vital.key, label: vital.label, unit: vital.unit, value: vital.read(record).value, at: record.measuredAt, context: record.context || null } : null;
  }).filter(Boolean);
}

const scope = (userId, personId) => ({ userId, monitoredPersonId: personId });

// Exams a link shows: the chosen ones, or all of that person.
const examFilesQuery = (query, ids) => ids?.length ? { ...query, _id: { $in: ids } } : query;

// Read-only picture of one person's record, limited to the chosen sections.
async function buildSnapshot(userId, person, sections, today = todayIso(), { examFileIds = [] } = {}) {
  const query = scope(userId, person.id);
  const want = section => sections.includes(section);
  const [care, vitals, labs, symptoms, cycle, files] = await Promise.all([
    want("allergies") || want("medications") || want("vaccines") ? CareRecord.find({ ...query, archived: { $ne: true } }).sort({ createdAt: -1 }).limit(500).lean() : [],
    want("vitals") ? Monitoring.find({ ...query, source: "recorded" }).sort({ measuredAt: -1 }).limit(200).lean() : [],
    want("labs") ? LabResult.find(query).sort({ date: -1 }).limit(500).lean() : [],
    want("symptoms") ? SymptomLog.find({ ...query, recordedAt: { $gte: new Date(Date.now() - 90 * DAY) } }).sort({ recordedAt: -1 }).limit(500).lean() : [],
    want("cycle") ? CycleEntry.find(query).sort({ startDate: -1 }).limit(24).lean() : [],
    want("files") ? ExamFile.find(examFilesQuery(query, examFileIds)).sort({ date: -1 }).limit(200).lean() : []
  ]);
  const pick = ({ name, dose, times, startDate, endDate, reaction, severity, date, nextDate, notes }) => ({ name, dose, times, startDate, endDate, reaction, severity, date, nextDate, notes });
  return {
    person: { name: person.name, age: person.age ?? null },
    generatedAt: new Date(),
    sections,
    ...(want("allergies") ? { allergies: care.filter(item => item.kind === "allergy" && item.status === "active").map(pick) } : {}),
    ...(want("medications") ? { medications: care.filter(item => item.kind === "medication" && item.status === "active").map(pick) } : {}),
    ...(want("vaccines") ? { vaccines: care.filter(item => item.kind === "vaccine" && item.status === "administered").slice(0, 30).map(pick) } : {}),
    ...(want("vitals") ? { vitals: latestVitals(vitals) } : {}),
    ...(want("labs") ? { labs: labGroups(labs).slice(0, 40).map(({ latest, previous, ...group }) => ({ ...group, latest: { date: latest.date, value: latest.value, unit: latest.unit, referenceMin: latest.referenceMin, referenceMax: latest.referenceMax }, previous: previous ? { date: previous.date, value: previous.value, unit: previous.unit } : null })) } : {}),
    ...(want("symptoms") ? { symptoms: symptomTrends(symptoms).map(({ latest, previous, ...trend }) => ({ ...trend, latest: { at: latest.recordedAt, intensity: latest.intensity, notes: latest.notes }, previous: previous ? { at: previous.recordedAt, intensity: previous.intensity } : null })) } : {}),
    ...(want("cycle") ? { cycle: cycleSummary(cycle, today) } : {}),
    ...(want("files") ? { files: files.map(({ _id, name, type, date, lab, format, pageCount, pages, thumb }) => ({ _id, name, type, date, lab, format, pageCount, files: pages.length, hasThumb: Boolean(thumb) })) } : {})
  };
}

function isoDay(value) { return new Date(value).toISOString().slice(0, 10); }

// "What changed since the last appointment". Everything is descriptive: the
// values are compared, never classified as good or bad.
async function consultationChanges(userId, person, { since: requested, today = todayIso() } = {}) {
  const query = scope(userId, person.id);
  const appointments = await CareRecord.find({ ...query, kind: "appointment", status: { $ne: "cancelled" } }).sort({ date: -1, time: -1 }).limit(200).lean();
  const lastAppointment = appointments.find(item => item.date && item.date < today) || null;
  const nextAppointment = [...appointments].reverse().find(item => item.date && item.date >= today && item.status === "scheduled") || null;
  const sinceDay = requested || lastAppointment?.date || isoDay(Date.parse(`${today}T00:00:00Z`) - 90 * DAY);
  const since = new Date(`${sinceDay}T00:00:00`);
  const sinceSource = requested ? "chosen" : lastAppointment ? "appointment" : "default";

  const [vitals, labs, symptoms, care, analyses, cycle] = await Promise.all([
    Monitoring.find({ ...query, source: "recorded" }).sort({ measuredAt: -1 }).limit(500).lean(),
    LabResult.find(query).sort({ date: -1 }).limit(1000).lean(),
    SymptomLog.find({ ...query, recordedAt: { $gte: since } }).sort({ recordedAt: -1 }).limit(500).lean(),
    CareRecord.find({ ...query, kind: { $in: ["medication", "allergy"] } }).sort({ createdAt: -1 }).limit(500).lean(),
    Analysis.find(person.id === "self" ? { userId, $or: [{ monitoredPersonId: "self" }, { monitoredPersonId: { $exists: false } }], createdAt: { $gte: since } } : { ...query, createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(50).select("type possibleCondition createdAt").lean(),
    CycleEntry.find(query).sort({ startDate: -1 }).limit(24).lean()
  ]);

  const after = vitals.filter(record => new Date(record.measuredAt) >= since);
  const before = vitals.filter(record => new Date(record.measuredAt) < since);
  const vitalChanges = VITALS.map(vital => {
    const nowRecord = after.find(record => vital.read(record));
    if (!nowRecord) return null;
    const oldRecord = before.find(record => vital.read(record));
    const now = vital.read(nowRecord), old = oldRecord ? vital.read(oldRecord) : null;
    return { key: vital.key, label: vital.label, unit: vital.unit, count: after.filter(record => vital.read(record)).length, now: { value: now.value, at: nowRecord.measuredAt }, before: old ? { value: old.value, at: oldRecord.measuredAt } : null, change: old && vital.key !== "bloodPressure" ? Number((now.number - old.number).toFixed(1)) : null };
  }).filter(Boolean);

  const labChanges = labGroups(labs).filter(group => group.latest.date >= sinceDay).map(group => ({ key: group.key, name: group.name, unit: group.unit, latest: { date: group.latest.date, value: group.latest.value }, previous: group.previous ? { date: group.previous.date, value: group.previous.value } : null, change: group.change, changePercent: group.changePercent, outside: group.outside, referenceMin: group.latest.referenceMin, referenceMax: group.latest.referenceMax }));

  const medications = care.filter(item => item.kind === "medication");
  const started = medications.filter(item => (item.startDate && item.startDate >= sinceDay) || (!item.startDate && new Date(item.createdAt) >= since));
  const ended = medications.filter(item => (item.endDate && item.endDate >= sinceDay && item.endDate <= today) || (item.status === "paused" && new Date(item.updatedAt) >= since));

  return {
    person: { name: person.name, age: person.age ?? null },
    since: sinceDay, sinceSource,
    lastAppointment: lastAppointment ? { name: lastAppointment.name, date: lastAppointment.date, professional: lastAppointment.professional || "" } : null,
    nextAppointment: nextAppointment ? { name: nextAppointment.name, date: nextAppointment.date, time: nextAppointment.time, professional: nextAppointment.professional || "", location: nextAppointment.location || "", questions: nextAppointment.questions || "" } : null,
    vitals: vitalChanges,
    labs: labChanges,
    symptoms: symptomTrends(symptoms).map(({ points, ...trend }) => ({ ...trend, isNew: !trend.previous && new Date(trend.firstAt) >= since })),
    medications: {
      started: started.map(item => ({ name: item.name, dose: item.dose, startDate: item.startDate || isoDay(item.createdAt) })),
      ended: ended.filter(item => !started.includes(item)).map(item => ({ name: item.name, dose: item.dose, endDate: item.endDate || isoDay(item.updatedAt), status: item.status }))
    },
    allergies: care.filter(item => item.kind === "allergy" && new Date(item.createdAt) >= since).map(item => ({ name: item.name, reaction: item.reaction })),
    analyses: analyses.map(item => ({ type: item.type, title: item.possibleCondition || "Relato registrado", createdAt: item.createdAt })),
    cycle: cycle.length ? cycleSummary(cycle, today) : null
  };
}

module.exports = { examFilesQuery, SHARE_SECTIONS, DEFAULT_SHARE_SECTIONS, buildSnapshot, consultationChanges, latestVitals };
