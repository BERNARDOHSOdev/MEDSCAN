// The cards of "Seu painel" on Início: which ones, in which order, and which
// three measurements the vitals card shows. Pure helpers, no screen code.
export const VITAL_IDS = ["bloodPressure", "heartRate", "spo2", "temperature", "weight", "waist", "glucose"];
export const PANEL_CARDS = {
  over: { title: "Suas medições", hint: "Cartão largo com 3 medidas à sua escolha", icon: "chart-line", group: "Sinais vitais", wide: true },
  bmi: { title: "IMC", hint: "Na faixa certa para a sua idade", icon: "human-male-height", group: "Sinais vitais", full: true },
  appointment: { title: "Consulta", hint: "Próxima consulta marcada", icon: "calendar-clock", group: "Agenda" },
  vaccine: { title: "Vacina", hint: "Próxima dose da carteira", icon: "needle", group: "Agenda" },
  meds: { title: "Remédios hoje", hint: "Quantas doses já tomou", icon: "pill", group: "Agenda" },
  lab: { title: "Último exame", hint: "Resultado e quanto mudou", icon: "test-tube", group: "Saúde" },
  symptom: { title: "Diário de sintomas", hint: "Como você tem se sentido", icon: "notebook-heart-outline", group: "Saúde" },
  allergy: { title: "Alergias", hint: "Lista rápida para mostrar", icon: "shield-alert-outline", group: "Saúde" },
  emergency: { title: "Cartão de emergência", hint: "Mostrar sem desbloquear", icon: "card-account-details-star-outline", group: "Saúde" },
  cycle: { title: "Ciclo", hint: "Dia do ciclo e próxima menstruação", icon: "water-outline", group: "Saúde" }
};
export const PANEL_IDS = [...Object.keys(PANEL_CARDS), ...VITAL_IDS.map(id => `v_${id}`)];
export const GROUPS = ["Sinais vitais", "Agenda", "Saúde"];
export const MAX_CARDS = 12;
// Looks of the measurements card, on Início and Prontuário alike.
export const PANEL_LOOKS = [
  { id: "strong", label: "Verde forte", hint: "3 medidas lado a lado" },
  { id: "focus", label: "Menta", hint: "1 medida grande com gráfico" }
];
export const panelLook = panel => PANEL_LOOKS.some(look => look.id === panel?.look) ? panel.look : PANEL_LOOKS[0].id;

// Smart default: Ciclo only when the signup says female; otherwise the last exam.
export function defaultPanel(sex) {
  return { items: ["over", "bmi", "appointment", sex === "female" ? "cycle" : "lab"], vitals: ["bloodPressure", "heartRate", "weight"] };
}

// Anything unknown or damaged falls back to the default for that person.
export function normalizePanel(saved, sex) {
  if (!saved || !Array.isArray(saved.items) || !Array.isArray(saved.vitals)) return defaultPanel(sex);
  const items = [...new Set(saved.items)].filter(id => PANEL_IDS.includes(id)).slice(0, MAX_CARDS);
  const vitals = [...new Set(saved.vitals)].filter(id => VITAL_IDS.includes(id)).slice(0, 3);
  const look = PANEL_LOOKS.some(option => option.id === saved.look) ? { look: saved.look } : {};
  return vitals.length ? { items, vitals, ...look } : { ...defaultPanel(sex), ...look };
}

export const removeCard = (panel, id) => ({ ...panel, items: panel.items.filter(item => item !== id) });
export const addCard = (panel, id) => panel.items.includes(id) || panel.items.length >= MAX_CARDS ? panel : { ...panel, items: [...panel.items, id] };
export function replaceCard(panel, from, to) {
  if (from === to || panel.items.includes(to)) return panel;
  return { ...panel, items: panel.items.map(item => item === from ? to : item) };
}
export function moveCard(panel, id, step) {
  const from = panel.items.indexOf(id), to = from + step;
  if (from < 0 || to < 0 || to >= panel.items.length) return panel;
  const items = [...panel.items];
  items.splice(to, 0, items.splice(from, 1)[0]);
  return { ...panel, items };
}
// Up to three measurements; picking a fourth drops the oldest pick. Never empty.
export function toggleVital(panel, id) {
  if (panel.vitals.includes(id)) return panel.vitals.length > 1 ? { ...panel, vitals: panel.vitals.filter(item => item !== id) } : panel;
  return { ...panel, vitals: [...panel.vitals, id].slice(-3) };
}

// Rows for the grid: wide and full cards alone, small ones in pairs, a lone last one fills the row.
export function panelRows(items, editing = false) {
  const rows = [];
  let pair = [];
  const flush = () => { if (pair.length) rows.push({ ids: pair, solo: pair.length === 1 && !editing }); pair = []; };
  for (const id of items) {
    if (PANEL_CARDS[id]?.wide || PANEL_CARDS[id]?.full) { flush(); rows.push({ ids: [id], solo: true, wide: true }); continue; }
    pair.push(id);
    if (pair.length === 2) flush();
  }
  flush();
  return rows;
}
