import { validateRegistration } from "./authValidation.js";

export const CONDITIONS = ["Hipertensão", "Diabetes", "Asma", "Colesterol alto", "Tireoide", "Enxaqueca", "Problema cardíaco", "Depressão ou ansiedade"];
export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function maskDate(text) {
  const digits = String(text).replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

// dd/mm/aaaa -> aaaa-mm-dd, or null when it is not a real past date.
export function parseBirthDate(text, now = new Date()) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text).trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso || date > now) return null;
  if (now.getUTCFullYear() - date.getUTCFullYear() > 120) return null;
  return iso;
}

export function decimal(text) {
  const value = Number(String(text).replace(",", ".").trim());
  return Number.isFinite(value) ? value : null;
}

export function validateStep(step, form) {
  if (step === 0) {
    const base = validateRegistration({ name: form.name, age: "30", email: form.email, password: form.password, confirmPassword: form.confirmPassword, whatsapp: form.whatsapp });
    return base;
  }
  if (step === 1) {
    if (!parseBirthDate(form.birthDate)) return "Informe sua data de nascimento no formato dia/mês/ano.";
    if (form.weight.trim() && !(decimal(form.weight) >= 1 && decimal(form.weight) <= 400)) return "Informe um peso válido em kg.";
    if (form.height.trim() && !(decimal(form.height) >= 0.3 && decimal(form.height) <= 2.6)) return "Informe a altura em metros, por exemplo 1,68.";
    return "";
  }
  if (step === 2 && (form.contactName.trim() || form.contactPhone.trim())) {
    if (!form.contactName.trim() || form.contactPhone.replace(/\D/g, "").length < 8) return "O contato de emergência precisa de nome e telefone com DDD.";
  }
  return "";
}

// Body for /auth/register. The birth date gives the API the age.
export function accountPayload(form) {
  const height = decimal(form.height);
  return {
    name: form.name.trim(), email: form.email.trim().toLowerCase(), password: form.password, whatsapp: form.whatsapp.trim(),
    birthDate: parseBirthDate(form.birthDate), sex: form.sex || undefined,
    heightCm: height ? Math.round(height * 100) : undefined, pregnant: form.sex === "female" && form.pregnant
  };
}

const split = text => String(text).split(/[,;\n]/).map(item => item.trim()).filter(Boolean);

// Requests made after the account exists. Each stands alone: one failing
// must not undo the account or the others.
export function followUpRequests(form) {
  const requests = [];
  const weight = decimal(form.weight);
  if (weight) requests.push({ method: "post", url: "/monitoring", data: { weight } });
  for (const name of split(form.allergies).slice(0, 10)) requests.push({ method: "post", url: "/care", data: { kind: "allergy", name: name.slice(0, 120) } });
  const contacts = form.contactName.trim() ? [{ name: form.contactName.trim(), relation: form.contactRelation.trim(), phone: form.contactPhone.trim() }] : [];
  const conditions = [...form.conditions, ...split(form.otherConditions)].join(", ");
  const hasCard = form.bloodType || conditions || form.medications.trim() || form.allergies.trim() || contacts.length || form.emergencyCard;
  if (hasCard) requests.push({ method: "put", url: "/emergency-card", data: {
    enabled: form.emergencyCard === true, fullName: form.name.trim(), bloodType: form.bloodType || "",
    allergies: split(form.allergies).join(", "), conditions, medications: form.medications.trim(), contacts
  } });
  if (form.aiConsent) requests.push({ method: "post", url: "/ai/consent", data: undefined });
  return requests;
}

export const emptyForm = () => ({
  name: "", email: "", whatsapp: "", password: "", confirmPassword: "",
  birthDate: "", sex: "", weight: "", height: "", bloodType: "", pregnant: false,
  conditions: [], otherConditions: "", allergies: "", medications: "", contactName: "", contactRelation: "", contactPhone: "",
  aiConsent: true, emergencyCard: false
});
