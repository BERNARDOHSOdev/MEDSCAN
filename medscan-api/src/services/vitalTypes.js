// Accepted input ranges for manual vital signs. They only reject typing
// mistakes and physiologically impossible values; they are NOT clinical
// reference ranges and must not be used to classify a measurement.
const VITAL_FIELDS = Object.freeze({
  systolic: { label: "Pressão sistólica", unit: "mmHg", min: 50, max: 260, integer: true },
  diastolic: { label: "Pressão diastólica", unit: "mmHg", min: 30, max: 160, integer: true },
  heartRate: { label: "Frequência cardíaca", unit: "bpm", min: 20, max: 250, integer: true },
  spo2: { label: "Saturação de oxigênio", unit: "%", min: 50, max: 100, integer: true },
  temperature: { label: "Temperatura", unit: "°C", min: 30, max: 45, decimals: 1 },
  weight: { label: "Peso", unit: "kg", min: 1, max: 400, decimals: 1 },
  waist: { label: "Circunferência abdominal", unit: "cm", min: 20, max: 250, decimals: 1 },
  glucose: { label: "Glicemia", unit: "mg/dL", min: 10, max: 900, integer: true }
});

const MEASUREMENT_CONTEXTS = Object.freeze(["rest", "post_exercise", "after_medication", "during_symptoms", "fasting", "after_meal", "other"]);

function validateVitals(body) {
  const values = {};
  for (const [key, field] of Object.entries(VITAL_FIELDS)) {
    const raw = body[key];
    if (raw === undefined || raw === null || raw === "") continue;
    if (typeof raw === "boolean") return { error: "Informe valores numéricos." };
    const value = Number(typeof raw === "string" ? raw.replace(",", ".") : raw);
    if (!Number.isFinite(value)) return { error: "Informe valores numéricos." };
    if (field.integer && !Number.isInteger(value)) return { error: `${field.label}: use um número inteiro.` };
    if (value < field.min || value > field.max) return { error: `${field.label}: informe um valor entre ${field.min} e ${field.max} ${field.unit}.` };
    values[key] = field.decimals ? Number(value.toFixed(field.decimals)) : value;
  }
  if ((values.systolic == null) !== (values.diastolic == null)) return { error: "Informe a pressão sistólica e a diastólica." };
  if (values.systolic != null && values.systolic <= values.diastolic) return { error: "A pressão sistólica deve ser maior que a diastólica." };
  if (!Object.keys(values).length) return { error: "Informe pelo menos um sinal vital." };
  return { values };
}

module.exports = { VITAL_FIELDS, MEASUREMENT_CONTEXTS, validateVitals };
