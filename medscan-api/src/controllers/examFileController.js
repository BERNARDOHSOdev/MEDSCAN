const mongoose = require("mongoose");
const { Zip, ZipPassThrough } = require("fflate");
const ExamFile = require("../models/ExamFile");
const LabResult = require("../models/LabResult");
const Profile = require("../models/Profile");
const storage = require("../services/examStorage");
const { personExists } = require("../services/people");
const { clientToday } = require("./healthLogController");
const exams = require("../services/examFiles");

const LIMIT = 1000;
const notFound = res => res.status(404).json({ message: "Exame não encontrado." });
const answerBadRequest = (res, error) => { if (error.status !== 400) throw error; return res.status(400).json({ message: error.message }); };

async function owned(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return ExamFile.findOne({ _id: req.params.id, userId: req.user._id }).lean();
}

// Every exam of the account: the gallery filters by person on the device.
async function list(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    if (!storage.enabled()) return res.json({ enabled: false, files: [] });
    if (req.query.only === "status") return res.json({ enabled: true });
    const [files, labs, profile, used] = await Promise.all([
      ExamFile.find({ userId: req.user._id }).sort({ date: -1, _id: -1 }).limit(LIMIT).lean(),
      LabResult.find({ userId: req.user._id, examFileId: { $ne: null } }).sort({ _id: 1 }).limit(LIMIT).lean(),
      Profile.findOne({ userId: req.user._id }).select("examStorageConsent").lean(),
      exams.usedBytes(req.user._id)
    ]);
    const results = {};
    for (const lab of labs) (results[String(lab.examFileId)] ||= []).push({ _id: lab._id, key: lab.key, name: lab.name, value: lab.value, unit: lab.unit, referenceMin: lab.referenceMin, referenceMax: lab.referenceMax });
    return res.json({ enabled: true, consent: profile?.examStorageConsent?.version === exams.EXAM_CONSENT_VERSION, usedBytes: used, quotaBytes: exams.quotaBytes(), files: files.map(file => ({ ...exams.view(file), results: results[String(file._id)] || [] })) });
  } catch (error) { next(error); }
}

async function create(req, res, next) {
  const stored = [];
  try {
    if (!storage.enabled()) return res.status(503).json({ message: "A guarda de arquivos ainda não está ligada neste servidor." });
    const personId = req.body.monitoredPersonId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    let details, checked;
    try {
      details = exams.cleanDetails(req.body, clientToday(req.body.today));
      checked = exams.checkFiles(req.files?.files, req.files?.thumb?.[0]);
    } catch (error) { return answerBadRequest(res, error); }

    // Health data sent to a storage provider that may be abroad: the person
    // agrees once, and the date is kept (LGPD art. 11 and 33).
    const profile = await Profile.findOne({ userId: req.user._id }).select("examStorageConsent").lean();
    if (profile?.examStorageConsent?.version !== exams.EXAM_CONSENT_VERSION) {
      if (req.body.consent !== "true") return res.status(403).json({ message: "Para guardar exames, aceite antes o aviso sobre onde os arquivos ficam." });
      await Profile.updateOne({ userId: req.user._id }, { $set: { examStorageConsent: { version: exams.EXAM_CONSENT_VERSION, acceptedAt: new Date() } }, $setOnInsert: { userId: req.user._id } }, { upsert: true });
    }

    const bytes = checked.pages.reduce((sum, page) => sum + page.buffer.length, checked.thumb?.buffer.length || 0);
    if (await exams.usedBytes(req.user._id) + bytes > exams.quotaBytes()) return res.status(413).json({ message: "Seu espaço para arquivos acabou. Apague algum exame antigo para guardar outro." });

    const save = async ({ buffer, mime }) => {
      const key = exams.newKey(req.user._id, mime);
      stored.push(key);
      await storage.put(key, buffer, mime);
      return { key, mime, size: buffer.length };
    };
    const pages = [];
    for (const page of checked.pages) pages.push(await save(page));
    const thumb = checked.thumb ? await save(checked.thumb) : null;
    const declared = Number(req.body.pageCount);
    const pageCount = checked.format === "photo" ? pages.length : Number.isInteger(declared) && declared > 0 && declared <= 2000 ? declared : 1;
    const file = await ExamFile.create({ ...details, userId: req.user._id, monitoredPersonId: personId, format: checked.format, pageCount, pages, thumb, bytes });
    return res.status(201).json({ ...exams.view(file), results: [] });
  } catch (error) {
    await Promise.all(stored.map(key => storage.remove(key).catch(() => console.error("Arquivo de exame sem registro no armazenamento:", key))));
    next(error);
  }
}

async function update(req, res, next) {
  try {
    const file = await owned(req);
    if (!file) return notFound(res);
    const personId = req.body.monitoredPersonId || file.monitoredPersonId;
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    let details;
    try { details = exams.cleanDetails({ name: file.name, type: file.type, date: file.date, lab: file.lab, ...req.body }, clientToday(req.body.today)); }
    catch (error) { return answerBadRequest(res, error); }
    const saved = await ExamFile.findOneAndUpdate({ _id: file._id, userId: req.user._id }, { $set: { ...details, monitoredPersonId: personId } }, { returnDocument: "after", runValidators: true }).lean();
    if (!saved) return notFound(res);
    // Values typed from this document follow it to the right person.
    if (personId !== file.monitoredPersonId) await LabResult.updateMany({ userId: req.user._id, examFileId: file._id }, { $set: { monitoredPersonId: personId } });
    return res.json(exams.view(saved));
  } catch (error) { next(error); }
}

async function remove(req, res, next) {
  try {
    const file = await owned(req);
    if (!file) return notFound(res);
    await exams.removeExamFiles({ _id: file._id, userId: req.user._id });
    return res.status(204).end();
  } catch (error) { next(error); }
}

async function content(req, res, next) {
  try {
    const file = await owned(req);
    if (!file) return notFound(res);
    return await exams.sendPage(res, file, req.params.part, { download: req.query.download === "1" });
  } catch (error) { next(error); }
}

// All original files in one .zip, read one at a time so memory stays low.
async function exportZip(req, res, next) {
  try {
    const files = await ExamFile.find({ userId: req.user._id }).sort({ date: 1 }).lean();
    if (!files.length) return res.status(404).json({ message: "Você ainda não guardou exames." });
    if (!storage.enabled()) return res.status(503).json({ message: "Não foi possível acessar os arquivos agora. Tente de novo em instantes." });
    const relatives = (await Profile.findOne({ userId: req.user._id }).select("relatives").lean())?.relatives || [];
    const folder = id => id === "self" ? "meus" : String(relatives.find(person => person.id === id)?.name || "familiar").replace(/[^\p{L}\p{N} -]/gu, "").trim() || "familiar";
    res.set("Content-Type", "application/zip");
    res.set("Cache-Control", "no-store");
    res.set("Content-Disposition", `attachment; filename="medscan-exames-${new Date().toISOString().slice(0, 10)}.zip"`);
    const zip = new Zip((error, chunk, final) => { if (error) return res.destroy(error); res.write(Buffer.from(chunk)); if (final) res.end(); });
    const names = new Set();
    for (const file of files) for (let index = 0; index < file.pages.length; index += 1) {
      if (res.destroyed) return;
      const buffer = await storage.get(file.pages[index].key);
      if (!buffer) continue;
      const path = `${folder(file.monitoredPersonId)}/${exams.downloadName(file, index)}`;
      let name = path;
      for (let copy = 2; names.has(name); copy += 1) name = path.replace(/(\.[a-z]+)$/, `-${copy}$1`);
      names.add(name);
      const entry = new ZipPassThrough(name);
      zip.add(entry);
      entry.push(buffer, true);
      if (res.writableNeedDrain) await new Promise(resolve => { const done = () => { res.off("drain", done); res.off("close", done); resolve(); }; res.once("drain", done); res.once("close", done); });
    }
    zip.end();
  } catch (error) { if (res.headersSent) return res.destroy(error); next(error); }
}

module.exports = { list, create, update, remove, content, exportZip };
