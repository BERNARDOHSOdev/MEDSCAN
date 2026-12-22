const crypto = require("crypto");

// A relative the account holder looks after. Only the name is required; every
// other field is optional and can be filled in later from the relative's page.
const RELATIONS = ["Mãe", "Pai", "Avó", "Avô", "Filho(a)", "Cônjuge", "Irmão(ã)", "Outro"];
const SEXES = ["female", "male", "na", ""];
const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", ""];
const SPECIAL_NEEDS = ["Mobilidade reduzida", "Usa marca-passo", "Audição reduzida", "Visão reduzida", "Memória / demência", "Acamado(a)", "Usa oxigênio"];
const CONSENT_VERSION = "2026-12-19";

const invalid = message => Object.assign(new Error(message), { status: 400 });
const text = (value, max, label) => {
  if (value == null) return "";
  if (typeof value !== "string") throw invalid(`${label} precisa ser texto.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw invalid(`${label} passou de ${max} caracteres.`);
  return trimmed;
};

function ageFrom(birthDate, now = new Date()) {
  if (!birthDate) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age -= 1;
  return age;
}

function birthDateOf(value, now = new Date()) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalid("Informe a data de nascimento no formato dia/mês/ano.");
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || date > now || ageFrom(value, now) > 120) throw invalid("Informe uma data de nascimento válida.");
  return value;
}

// Heights with their dates: a child's IMC needs the height of that time. One
// entry per day, the latest 60.
function heightLogWith(log, cm, now = new Date()) {
  const kept = (Array.isArray(log) ? log : []).filter(item => new Date(item.at).toDateString() !== now.toDateString());
  return cm ? [...kept, { cm, at: now }].slice(-60) : Array.isArray(log) ? log : [];
}

function list(value, { max, each, allowed, label }) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw invalid(`${label} precisa ser uma lista.`);
  const items = [...new Set(value.map(item => text(item, each, label)).filter(Boolean))];
  if (items.length > max) throw invalid(`Escolha até ${max} itens em ${label.toLowerCase()}.`);
  if (allowed && items.some(item => !allowed.includes(item))) throw invalid(`Opção inválida em ${label.toLowerCase()}.`);
  return items;
}

function contactOf(value) {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) throw invalid("Contato de emergência inválido.");
  const name = text(value.name, 80, "O nome do contato");
  const relation = text(value.relation, 40, "O parentesco do contato");
  const phone = typeof value.phone === "string" ? value.phone.replace(/[^\d+() -]/g, "").trim().slice(0, 25) : "";
  if (!name && !phone) return null;
  if (!name || phone.replace(/\D/g, "").length < 8) throw invalid("O contato de emergência precisa de nome e telefone com DDD.");
  return { name, relation, phone };
}

// Builds the stored relative from the request body. `current` is the stored
// version when editing: fields the body leaves out keep their value, and the
// id, consent and emergency link can never be set by the client.
function cleanRelative(body = {}, current = null, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw invalid("Dados do familiar inválidos.");
  const has = key => Object.prototype.hasOwnProperty.call(body, key);
  const pick = (key, read) => has(key) ? read(body[key]) : current ? current[key] : read(undefined);

  const name = pick("name", value => text(value, 80, "O nome"));
  if (!name) throw invalid("Informe o nome do familiar.");
  const relation = pick("relation", value => { const item = text(value, 30, "O parentesco"); if (item && !RELATIONS.includes(item)) throw invalid("Parentesco inválido."); return item; });
  const birthDate = pick("birthDate", value => birthDateOf(value, now));
  const age = birthDate ? ageFrom(birthDate, now) : pick("age", value => {
    if (value == null || value === "") return null;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0 || number > 120) throw invalid("Informe uma idade entre 0 e 120 anos.");
    return number;
  });
  const sex = pick("sex", value => { const item = value == null ? "" : value; if (!SEXES.includes(item)) throw invalid("Sexo inválido."); return item; });
  const pregnant = sex === "female" && pick("pregnant", value => value === true) === true;
  const heightCm = pick("heightCm", value => {
    if (value == null || value === "") return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 30 || number > 260) throw invalid("Informe a altura em metros, por exemplo 1,58.");
    return Math.round(number);
  });
  // Saving the form again with the same height is not a new measurement.
  const heightLog = heightCm && heightCm !== current?.heightCm ? heightLogWith(current?.heightLog, heightCm, now) : current?.heightLog || [];
  const bloodType = pick("bloodType", value => { const item = value == null ? "" : value; if (!BLOOD_TYPES.includes(item)) throw invalid("Tipo sanguíneo inválido."); return item; });
  const specialNeeds = pick("specialNeeds", value => list(value, { max: SPECIAL_NEEDS.length, each: 40, allowed: SPECIAL_NEEDS, label: "Atenção especial" }));
  const conditions = pick("conditions", value => list(value, { max: 20, each: 60, label: "Condições" }));
  const emergencyContact = pick("emergencyContact", contactOf);
  const doctor = pick("doctor", value => text(value, 80, "O médico"));
  const reminders = pick("reminders", value => value !== false);
  const aiProfile = pick("aiProfile", value => value !== false);

  if (!current && body.consent !== true) throw invalid("Confirme que a pessoa (ou o responsável legal) concorda com o cadastro.");
  const consent = current?.consent || { at: now, version: CONSENT_VERSION };

  const wantsCard = has("emergencyCardEnabled") ? body.emergencyCardEnabled === true : current?.emergencyCard?.enabled === true;
  const card = current?.emergencyCard || null;
  const emergencyCard = wantsCard || card
    ? { enabled: wantsCard, publicId: card?.publicId || crypto.randomBytes(12).toString("base64url"), accessCount: card?.accessCount || 0, lastAccessAt: card?.lastAccessAt || null }
    : null;

  return {
    id: current?.id || `relative-${crypto.randomBytes(6).toString("hex")}`,
    name, relation: relation || "", birthDate, age: age ?? null, sex, pregnant, pregnancy: pregnant ? current?.pregnancy || null : null, heightCm, heightLog, bloodType,
    specialNeeds, conditions, emergencyContact, doctor, reminders, aiProfile, emergencyCard, consent,
    icon: current?.icon || "account-heart",
    createdAt: current?.createdAt || now,
    updatedAt: now
  };
}

// What the AI may know about the person a report is about: only what the
// account holder typed, and for a relative only while aiProfile is on.
function aiPersonProfile(person) {
  if (!person) return null;
  if (person.id !== "self" && person.aiProfile === false) return null;
  const sexLabel = { female: "feminino", male: "masculino" }[person.sex] || null;
  const out = {
    ...(person.age != null ? { idade: person.age } : {}),
    ...(sexLabel ? { sexoBiologico: sexLabel } : {}),
    ...(person.pregnant ? { gestante: true } : {}),
    ...(person.conditions?.length ? { condicoesInformadas: person.conditions } : {}),
    ...(person.specialNeeds?.length ? { atencaoEspecial: person.specialNeeds } : {})
  };
  return Object.keys(out).length ? out : null;
}

module.exports = { cleanRelative, birthDateOf, heightLogWith, aiPersonProfile, ageFrom, RELATIONS, SPECIAL_NEEDS, BLOOD_TYPES, CONSENT_VERSION };
