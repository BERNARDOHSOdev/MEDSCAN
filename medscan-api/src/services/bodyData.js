const { birthDateOf, heightLogWith } = require("./relatives");

// Body basics used by the IMC screen, for the account holder or a relative.
const SEXES = ["female", "male", "na", ""];
const invalid = message => Object.assign(new Error(message), { status: 400 });

// Weeks are typed as they are today and stored as a start date, so they keep
// counting by themselves. `today` is the person's own calendar day.
function pregnancyOf(value, now) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid("Informe a semana da gravidez e o peso de antes.");
  const weeks = value.weeks, weight = value.weightBefore;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 42) throw invalid("Informe a semana da gravidez, de 1 a 42.");
  if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 25 || weight > 300) throw invalid("Informe o peso de antes da gravidez em kg.");
  let today = now;
  if (value.today != null) {
    const date = typeof value.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.today) ? new Date(`${value.today}T12:00:00Z`) : new Date(NaN);
    if (!(Math.abs(date - now) <= 2 * 86400000)) throw invalid("Data de hoje inválida.");
    today = date;
  }
  return { startedOn: new Date(today.getTime() - weeks * 7 * 86400000).toISOString().slice(0, 10), weightBefore: Math.round(weight * 10) / 10, multiple: value.multiple === true };
}

// Only the fields present in the body change. Returns what to store.
function cleanBody(body = {}, current = {}, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw invalid("Dados inválidos.");
  const has = key => Object.prototype.hasOwnProperty.call(body, key);
  const out = {};
  if (has("birthDate")) {
    out.birthDate = birthDateOf(body.birthDate, now);
    if (!out.birthDate) throw invalid("Informe a data de nascimento no formato dia/mês/ano.");
  }
  if (has("sex")) {
    if (!SEXES.includes(body.sex)) throw invalid("Sexo inválido.");
    out.sex = body.sex;
  }
  if (has("heightCm")) {
    if (typeof body.heightCm !== "number" || !Number.isFinite(body.heightCm) || body.heightCm < 30 || body.heightCm > 260) throw invalid("Informe a altura em metros, por exemplo 1,58.");
    out.heightCm = Math.round(body.heightCm);
    out.heightLog = heightLogWith(current.heightLog, out.heightCm, now);
  }
  const sex = out.sex ?? current.sex ?? "";
  if (has("pregnant") || sex !== "female") {
    out.pregnant = sex === "female" && body.pregnant === true;
    if (!out.pregnant) out.pregnancy = null;
  }
  if ((out.pregnant ?? current.pregnant === true) && has("pregnancy")) out.pregnancy = pregnancyOf(body.pregnancy, now);
  return out;
}

module.exports = { cleanBody };
