import { BLOOD_TYPES, decimal, maskDate, parseBirthDate } from "./registerForm.js";

export { BLOOD_TYPES, maskDate };
export const RELATIONS = ["Mãe", "Pai", "Avó", "Avô", "Filho(a)", "Cônjuge", "Irmão(ã)", "Outro"];
export const SPECIAL_NEEDS = ["Mobilidade reduzida", "Usa marca-passo", "Audição reduzida", "Visão reduzida", "Memória / demência", "Acamado(a)", "Usa oxigênio"];
export const RELATIVE_CONDITIONS = ["Hipertensão", "Diabetes", "Colesterol alto", "Problema cardíaco", "Tireoide", "Asma", "Osteoporose", "Artrose", "Depressão ou ansiedade"];

const split = text => String(text).split(/[,;\n]/).map(item => item.trim()).filter(Boolean);
const isoToBr = iso => iso ? iso.split("-").reverse().join("/") : "";

// Age from an ISO birth date, as the API computes it.
export function ageFromBirthDate(iso, now = new Date()) {
  if (!iso) return null;
  const [year, month, day] = iso.split("-").map(Number);
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age -= 1;
  return age;
}

export const emptyMedicine = () => ({ name: "", dose: "", times: "" });

// "8h, 20:00" -> ["08:00", "20:00"]; null when any time is not a real hour.
export function parseTimes(text) {
  const parts = String(text).split(/[,;\s]+/).map(item => item.trim()).filter(Boolean);
  if (!parts.length || parts.length > 12) return null;
  const times = [];
  for (const part of parts) {
    const match = /^(\d{1,2})(?:[:hH](\d{2})?)?$/.exec(part);
    if (!match) return null;
    const hour = Number(match[1]); const minute = Number(match[2] || 0);
    if (hour > 23 || minute > 59) return null;
    times.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  }
  return [...new Set(times)].sort();
}

// Form state. When editing, it starts from the stored relative.
export function emptyRelativeForm(relative = null) {
  const known = relative ? RELATIVE_CONDITIONS.filter(item => relative.conditions?.includes(item)) : [];
  return {
    name: relative?.name || "", relation: relative?.relation || "",
    birthDate: isoToBr(relative?.birthDate), useAge: Boolean(relative && !relative.birthDate && relative.age != null), age: relative?.age != null && !relative?.birthDate ? String(relative.age) : "",
    sex: relative?.sex || "", pregnant: relative?.pregnant === true,
    weight: "", height: relative?.heightCm ? String(relative.heightCm / 100).replace(".", ",") : "", bloodType: relative?.bloodType || "",
    specialNeeds: relative?.specialNeeds || [],
    conditions: known, otherConditions: (relative?.conditions || []).filter(item => !known.includes(item)).join(", "),
    allergies: "", medications: [],
    contactName: relative?.emergencyContact?.name || "", contactRelation: relative?.emergencyContact?.relation || "", contactPhone: relative?.emergencyContact?.phone || "",
    doctor: relative?.doctor || "",
    consent: false,
    reminders: relative ? relative.reminders === true : true,
    emergencyCard: relative?.emergencyCard?.enabled === true,
    aiProfile: relative ? relative.aiProfile !== false : true
  };
}

export function validateRelativeStep(step, form, { editing = false, now = new Date() } = {}) {
  if (step === 0) {
    if (!form.name.trim()) return "Informe o nome do familiar.";
    if (form.name.trim().length > 80) return "O nome pode ter até 80 caracteres.";
    if (form.useAge) {
      if (form.age.trim() && !(Number.isInteger(Number(form.age)) && Number(form.age) >= 0 && Number(form.age) <= 120)) return "Informe uma idade entre 0 e 120 anos.";
    } else if (form.birthDate.trim() && !parseBirthDate(form.birthDate, now)) return "Informe a data de nascimento no formato dia/mês/ano.";
    return "";
  }
  if (step === 1) {
    if (form.weight.trim() && !(decimal(form.weight) >= 1 && decimal(form.weight) <= 400)) return "Informe um peso válido em kg.";
    if (form.height.trim() && !(decimal(form.height) >= 0.3 && decimal(form.height) <= 2.6)) return "Informe a altura em metros, por exemplo 1,58.";
    return "";
  }
  if (step === 2) {
    for (const medicine of form.medications.filter(item => item.name.trim() || item.dose.trim() || item.times.trim())) {
      if (!medicine.name.trim()) return "Informe o nome de cada remédio.";
      if (!medicine.dose.trim()) return `Informe a dose de ${medicine.name.trim()}, como na receita.`;
      if (!parseTimes(medicine.times)) return `Informe os horários de ${medicine.name.trim()}, por exemplo 08:00, 20:00.`;
    }
    if ((form.contactName.trim() || form.contactPhone.trim()) && (!form.contactName.trim() || form.contactPhone.replace(/\D/g, "").length < 8)) return "O contato de emergência precisa de nome e telefone com DDD.";
  }
  if (step === 3 && !editing && !form.consent) return "Confirme que a pessoa (ou o responsável legal) concorda com o cadastro.";
  return "";
}

// Body for POST/PUT /profile/relatives.
export function relativePayload(form, { editing = false } = {}) {
  const height = decimal(form.height);
  const contact = form.contactName.trim() || form.contactPhone.trim() ? { name: form.contactName.trim(), relation: form.contactRelation.trim(), phone: form.contactPhone.trim() } : null;
  return {
    name: form.name.trim(), relation: form.relation,
    birthDate: form.useAge ? "" : parseBirthDate(form.birthDate) || "",
    age: form.useAge && form.age.trim() ? Number(form.age) : null,
    sex: form.sex, pregnant: form.sex === "female" && form.pregnant,
    heightCm: form.height.trim() && height ? Math.round(height * 100) : null,
    bloodType: form.bloodType, specialNeeds: form.specialNeeds,
    conditions: [...form.conditions, ...split(form.otherConditions)],
    emergencyContact: contact, doctor: form.doctor.trim(),
    reminders: form.reminders, emergencyCardEnabled: form.emergencyCard, aiProfile: form.aiProfile,
    ...(editing ? {} : { consent: form.consent === true })
  };
}

// After the relative exists: the first weight becomes a vital, allergies and
// medicines become real records in the relative's prontuário.
export function relativeFollowUps(form, personId) {
  const requests = [];
  const weight = decimal(form.weight);
  if (form.weight.trim() && weight) requests.push({ method: "post", url: "/monitoring", data: { weight, monitoredPersonId: personId } });
  for (const name of split(form.allergies).slice(0, 10)) requests.push({ method: "post", url: "/care", data: { kind: "allergy", name: name.slice(0, 120), monitoredPersonId: personId } });
  for (const medicine of form.medications.filter(item => item.name.trim()).slice(0, 10)) {
    requests.push({ method: "post", url: "/care", data: { kind: "medication", name: medicine.name.trim().slice(0, 120), dose: medicine.dose.trim().slice(0, 120), times: parseTimes(medicine.times) || [], monitoredPersonId: personId } });
  }
  return requests;
}

export const sexLabel = sex => ({ female: "Feminino", male: "Masculino" })[sex] || "";
