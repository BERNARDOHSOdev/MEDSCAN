const Monitoring = require("../models/Monitoring");
const Device = require("../models/Device");
const Profile = require("../models/Profile");
const { VITAL_FIELDS, MEASUREMENT_CONTEXTS, validateVitals } = require("../services/vitalTypes");

async function getMonitoring(req, res, next) {
  try {
    const personId = req.query.personId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    const records = await Monitoring.find({ userId: req.user._id, monitoredPersonId: personId, source: "recorded" }).sort({ measuredAt: -1 }).limit(100).lean();
    const profile = await Profile.findOne({ userId: req.user._id });
    const relative = profile?.relatives?.find(item => item.id === personId);
    const events = require("../services/monitoringEvents").monitoringEvents(records);
    return res.json({
      monitoredPerson: { id: personId, name: relative?.name || req.user.name, age: relative?.age ?? req.user.age, relation: relative?.relation || "Meu monitoramento", status: records.length ? "Medições registradas" : "Sem medições" },
      vitals: latestVitals(records),
      measuredAt: records[0]?.measuredAt || null,
      alerts: events.slice(0, 3).map(event => ({ title: `Variação de ${event.label.toLowerCase()}`, description: `${event.previousValue} → ${event.value} ${event.unit}`, measuredAt: event.measuredAt, level: "Registro" }))
    });
  } catch (error) { next(error); }
}

// Latest value of each vital, read independently: one record may hold only
// some of them. Legacy "120/80" strings are kept for older records.
function latestVitals(records) {
  const vitals = {};
  for (const key of Object.keys(VITAL_FIELDS)) vitals[key] = records.find(record => record[key] != null)?.[key] ?? null;
  const pressure = records.find(record => record.systolic != null || record.bloodPressure);
  vitals.bloodPressure = pressure ? (pressure.systolic != null ? `${pressure.systolic}/${pressure.diastolic}` : pressure.bloodPressure) : null;
  vitals.sleep = records.find(record => record.sleep != null)?.sleep ?? null;
  return vitals;
}

async function personExists(userId, personId) {
  if (personId === "self") return true;
  const profile = await Profile.findOne({ userId });
  return Boolean(profile?.relatives?.some(person => person.id === personId));
}

async function getMonitoringHistory(req, res, next) {
  try {
    const personId = req.query.personId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    const records = await Monitoring.find({ userId: req.user._id, monitoredPersonId: personId, source: "recorded" }).sort({ measuredAt: -1, _id: -1 }).limit(100).lean();
    return res.json({ records, events: require("../services/monitoringEvents").monitoringEvents(records), limit: 100 });
  } catch (error) { next(error); }
}

async function createMonitoring(req, res, next) {
  try {
    const personId = req.body.monitoredPersonId || "self";
    if (!await personExists(req.user._id, personId)) return res.status(404).json({ message: "Pessoa não encontrada." });
    const { values, error } = validateVitals(req.body);
    if (error) return res.status(400).json({ message: error });
    const context = req.body.context || null;
    if (context && !MEASUREMENT_CONTEXTS.includes(context)) return res.status(400).json({ message: "Contexto da medição inválido." });
    const measuredAt = req.body.measuredAt ? new Date(req.body.measuredAt) : new Date();
    if (!Number.isFinite(measuredAt.getTime()) || measuredAt.getTime() > Date.now() + 60000) return res.status(400).json({ message: "Informe uma data válida, sem horário futuro." });
    const monitoring = await Monitoring.create({ userId: req.user._id, monitoredPersonId: personId, source: "recorded", origin: "manual", measuredAt, ...values, context, note: String(req.body.note || "").slice(0,500) });
    return res.status(201).json(monitoring);
  } catch (error) { next(error); }
}

async function getDevices(req, res, next) {
  try {
    const devices = await Device.find({ userId: req.user._id }).sort({ name: 1 });
    // There is no live integration capable of verifying connection or battery.
    // Old demo records may already exist, so never expose their values as real.
    return res.json(devices.map(device => ({
      ...(typeof device.toObject === "function" ? device.toObject() : device),
      connected: false,
      battery: null,
      lastSync: null
    })));
  } catch (error) {
    next(error);
  }
}

async function createDevice(req, res, next) {
  try {
    const device = await Device.create({
      userId: req.user._id,
      name: req.body.name,
      type: req.body.type,
      battery: null,
      connected: false
    });

    return res.status(201).json(device);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getMonitoring,
  latestVitals,
  getMonitoringHistory,
  createMonitoring,
  getDevices,
  createDevice
};
