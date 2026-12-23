const mongoose = require("mongoose");
const CycleEntry = require("../models/CycleEntry");
const ExamFile = require("../models/ExamFile");
const LabResult = require("../models/LabResult");
const PreventiveExam = require("../models/PreventiveExam");
const SymptomLog = require("../models/SymptomLog");
const { personExists } = require("../services/people");
const logs = require("../services/healthLogs");

// The diaries share the same rules: every query is scoped to the
// authenticated account and to a person that belongs to it, and an update can
// never move a record to another account, person or diary.
const KINDS = {
  cycle: { model: CycleEntry, sort: { startDate: -1, _id: -1 }, limit: 240, validate: (body, today) => logs.validateCycle(body, today), summarize: (records, today) => logs.cycleSummary(records, today) },
  labs: { model: LabResult, sort: { date: -1, _id: -1 }, limit: 1000, validate: (body, today) => logs.validateLab(body, today), summarize: records => ({ groups: logs.labGroups(records) }) },
  symptoms: { model: SymptomLog, sort: { recordedAt: -1, _id: -1 }, limit: 1000, validate: body => logs.validateSymptom(body), summarize: records => ({ trends: logs.symptomTrends(records) }) },
  preventive: { model: PreventiveExam, sort: { date: -1, _id: -1 }, limit: 500, validate: (body, today) => logs.validatePreventive(body, today), summarize: () => ({}) }
};

// The client sends its own calendar day so "today" matches the user's time
// zone; anything that is not a date close to the server's clock is ignored.
function clientToday(value) {
  const server = logs.todayIso();
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return server;
  return Math.abs(Date.parse(value) - Date.parse(server)) <= 86400000 ? value : server;
}

function kindOf(req, res) {
  const kind = KINDS[req.params.kind];
  if (!kind) res.status(404).json({ message: "Diário não encontrado." });
  return kind;
}

async function list(req, res, next) {
  try {
    const kind = kindOf(req, res); if (!kind) return;
    const personId = req.query.personId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    const records = await kind.model.find({ userId: req.user._id, monitoredPersonId: personId }).sort(kind.sort).limit(kind.limit).lean();
    return res.json({ records, summary: kind.summarize(records, clientToday(req.query.today)), limit: kind.limit });
  } catch (error) { next(error); }
}

async function save(req, res, next) {
  try {
    const kind = kindOf(req, res); if (!kind) return;
    let existing = null;
    if (req.params.id) {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Registro não encontrado." });
      existing = await kind.model.findOne({ _id: req.params.id, userId: req.user._id });
      if (!existing) return res.status(404).json({ message: "Registro não encontrado." });
    }
    const personId = existing?.monitoredPersonId || req.body.monitoredPersonId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    let values;
    try { values = kind.validate({ ...(existing?.toObject() || {}), ...req.body }, clientToday(req.body.today)); }
    catch (error) { return res.status(400).json({ message: error.message }); }
    // A result can point to the document it was typed from, if it belongs to
    // the same account and person.
    if (req.params.kind === "labs" && !existing && req.body.examFileId) {
      const file = mongoose.isValidObjectId(req.body.examFileId) && await ExamFile.findOne({ _id: req.body.examFileId, userId: req.user._id, monitoredPersonId: personId }).select("_id").lean();
      if (!file) return res.status(404).json({ message: "Arquivo do exame não encontrado." });
      values.examFileId = file._id;
    }
    const record = existing
      ? await kind.model.findOneAndUpdate({ _id: existing._id, userId: req.user._id }, { $set: values }, { returnDocument: "after", runValidators: true })
      : await kind.model.create({ ...values, userId: req.user._id, monitoredPersonId: personId });
    return res.status(existing ? 200 : 201).json(record);
  } catch (error) { next(error); }
}

async function remove(req, res, next) {
  try {
    const kind = kindOf(req, res); if (!kind) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Registro não encontrado." });
    const result = await kind.model.deleteOne({ _id: req.params.id, userId: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: "Registro não encontrado." });
    return res.status(204).end();
  } catch (error) { next(error); }
}

module.exports = { list, save, remove, KINDS, clientToday };
