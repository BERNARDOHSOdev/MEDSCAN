const { validDate } = require("../services/careValidation");
const { personInfo } = require("../services/people");
const { consultationChanges } = require("../services/healthSnapshot");
const { clientToday } = require("./healthLogController");

async function changes(req, res, next) {
  try {
    const person = await personInfo(req.user, req.query.personId || "self");
    if (!person) return res.status(404).json({ message: "Pessoa não encontrada." });
    const since = req.query.since || "";
    if (since && !validDate(since)) return res.status(400).json({ message: "Data inicial inválida." });
    return res.json(await consultationChanges(req.user._id, person, { since: since || null, today: clientToday(req.query.today) }));
  } catch (error) { next(error); }
}

module.exports = { changes };
