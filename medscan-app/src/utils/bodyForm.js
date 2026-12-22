// State and checks of the short form on the IMC screen.
import { decimal, parseBirthDate } from "./registerForm.js";
import { pregnancyWeeks } from "./bmi.js";

const comma = value => String(value).replace(".", ",");

export function bodyFormOf(person, only) {
  const weeks = pregnancyWeeks(person.pregnancy);
  return {
    birthDate: person.birthDate ? person.birthDate.split("-").reverse().join("/") : "", sex: person.sex || "",
    // When the height is being asked again it starts empty, so an old one is not confirmed by accident.
    height: person.heightCm && !only?.includes("height") ? comma(person.heightCm / 100) : "",
    pregnant: person.pregnant === true, weeks: weeks && weeks <= 42 ? String(weeks) : "",
    weightBefore: person.pregnancy?.weightBefore ? comma(person.pregnancy.weightBefore) : "", multiple: person.pregnancy?.multiple === true
  };
}

// Only what was asked and changed goes to the API.
export function bodyPayload(form, person, only, today, now = new Date()) {
  const asks = key => !only || only.includes(key), payload = {};
  if (asks("birthDate") && (only || form.birthDate.trim())) {
    const birthDate = parseBirthDate(form.birthDate, now);
    if (!birthDate) return { error: "Informe a data de nascimento no formato dia/mês/ano." };
    if (birthDate !== person.birthDate) payload.birthDate = birthDate;
  }
  if (asks("sex")) {
    if (only && !["female", "male"].includes(form.sex)) return { error: "As curvas de crescimento são separadas por sexo biológico. Escolha uma opção." };
    if (form.sex !== (person.sex || "")) payload.sex = form.sex;
  }
  if (asks("height") && (only || form.height.trim())) {
    // "165" is a common way of writing 1,65.
    let height = decimal(form.height);
    if (height >= 30 && height <= 260) height /= 100;
    if (!form.height.trim() || !(height >= 0.3 && height <= 2.6)) return { error: "Informe a altura em metros, por exemplo 1,65." };
    const cm = Math.round(height * 100);
    if (only || cm !== person.heightCm) payload.heightCm = cm;
  }
  const canBePregnant = form.sex === "female";
  if (asks("pregnancy") && canBePregnant) {
    if (form.pregnant !== person.pregnant) payload.pregnant = form.pregnant;
    if (form.pregnant) {
      const weeks = Number(form.weeks), weightBefore = decimal(form.weightBefore);
      if (!Number.isInteger(weeks) || weeks < 1 || weeks > 42) return { error: "Informe a semana da gravidez, de 1 a 42." };
      if (!form.weightBefore.trim() || !(weightBefore >= 25 && weightBefore <= 300)) return { error: "Informe o peso de antes da gravidez em kg." };
      const old = person.pregnancy;
      if (!old || pregnancyWeeks(old, now.getTime()) !== weeks || old.weightBefore !== weightBefore || (old.multiple === true) !== form.multiple) payload.pregnancy = { weeks, weightBefore, multiple: form.multiple, today };
    }
  }
  return { payload };
}
