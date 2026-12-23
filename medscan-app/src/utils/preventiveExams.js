// "Exames preventivos em dia": which routine exams fit the person's age and sex
// and whether each one is up to date. Pure functions so they can be tested.
//
// Only intervals with a public Brazilian source are applied (read on 2026-12-23).
// Everything else is "ask": the date to repeat has to come from the person's own
// doctor. This list needs review by a health professional before the app is
// offered to the public.
import { norm, addToIso } from "./vaccination.js";
import { ageFromBirthDate } from "./relativeForm.js";

export const PREVENTIVE_EXAMS = [
  {
    id: "mammography", name: "Mamografia", ask: "minha mamografia", icon: "ribbon", sex: "female", min: 50, max: 74, everyMonths: 24,
    rule: "Ministério da Saúde: dos 50 aos 74 anos, a cada 2 anos. Dos 40 aos 49, converse com o profissional de saúde.",
    url: "https://agenciagov.ebc.com.br/noticias/202509/ministerio-da-saude-garante-acesso-a-mamografia-a-partir-dos-40-anos",
    results: [{ id: "normal", label: "Deu normal" }, { id: "other", label: "Alterado ou não sei" }],
    match: /mamograf/
  },
  {
    id: "hpv", name: "Colo do útero (HPV)", ask: "o exame de HPV do colo do útero", icon: "test-tube", sex: "female", min: 25, max: 64, everyMonths: 60,
    rule: "Ministério da Saúde: dos 25 aos 64 anos, a cada 5 anos depois de um teste de HPV negativo. Papanicolau ou resultado alterado têm outro prazo.",
    url: "https://www.cofen.gov.br/ministerio-da-saude-publica-novas-diretrizes-para-rastreamento-do-cancer-do-colo-do-utero/",
    results: [{ id: "normal", label: "Teste de HPV, deu negativo" }, { id: "other", label: "Papanicolau, alterado ou não sei" }],
    match: /\bhpv\b|papanicolau|preventivo|citopatolog|colpocitolog/
  },
  {
    // The Ministry advises against routine screening and the medical societies
    // advise it from 50, so it is a talk with the doctor, never "Falta fazer".
    id: "prostate", name: "Próstata (PSA)", ask: "uma consulta para falar do exame de próstata", icon: "human-male", sex: "male", min: 50, max: 75, optional: true,
    rule: "Sociedades médicas brasileiras: a partir dos 50 anos, ou dos 45 para homens negros ou com casos na família. O Ministério da Saúde não recomenda como rotina para todos sem sintomas. Decida com o seu médico.",
    url: "https://iclnoticias.com.br/primeira-diretriz-conjunta-cancer-prostata/",
    match: /\bpsa\b|prostat/
  },
  {
    id: "fit", name: "Teste de intestino (FIT)", ask: "o teste de intestino, o FIT", icon: "flask-outline", min: 50, max: 75,
    rule: "INCA: teste FIT dos 50 aos 75 anos, para quem não tem sintomas. O prazo para repetir é combinado com o seu médico.",
    url: "https://www.gov.br/inca/pt-br/assuntos/noticias/2026/sus-adota-novo-exame-para-detectar-cancer-de-intestino-antes-dos-sintomas",
    match: /sangue oculto|\bfit\b|imunoquimico fecal/
  },
  {
    id: "glucose", name: "Glicose", ask: "o exame de glicose", icon: "water-outline", min: 35,
    rule: "Sociedade Brasileira de Diabetes: exame a partir dos 35 anos. O prazo para repetir depende dos seus riscos e é combinado com o seu médico.",
    url: "https://portal.afya.com.br/endocrinologia/sbd-atualiza-diretriz-de-diagnostico-do-diabetes-tipo-2",
    match: /glicose|glicemia|glicada|hba1c/
  },
  {
    // No public source found for the starting age, so it is never "Falta fazer".
    id: "cholesterol", name: "Colesterol", ask: "o exame de colesterol", icon: "heart-outline", min: 35, optional: true,
    rule: "Idade e prazo combinados com o seu médico.",
    match: /colesterol|\bldl\b|\bhdl\b|lipidograma|perfil lipidico/
  }
];

export const PREVENTIVE_STATUS = {
  late: { label: "Vencido", icon: "clock-outline" },
  todo: { label: "Falta fazer", icon: "plus" },
  ask: { label: "Ver com o médico", icon: "stethoscope" },
  ok: { label: "Em dia", icon: "check" }
};
const ORDER = ["late", "todo", "ask", "ok"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthYear = iso => `${MONTHS[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// When to repeat: the doctor's date always wins; the public interval only counts
// for a result the person marked as normal.
export function dueDate(exam, record) {
  if (!record) return "";
  if (record.nextDate) return record.nextDate;
  return exam.everyMonths && record.followsRule ? addToIso(record.date, { months: exam.everyMonths }) : "";
}

// Newest exam kept in "Meus exames" or typed in the lab results that looks like
// this one. It is only offered as a date to confirm, never counted by itself.
function foundElsewhere(exam, sources, last) {
  return sources.filter(item => item.date && exam.match.test(norm(item.name)) && (!last || item.date > last.date))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

export function preventiveOverview({ person = {}, records = [], sources = [], today }) {
  const age = person.birthDate ? ageFromBirthDate(person.birthDate, new Date(`${today}T12:00:00Z`)) : person.age ?? null;
  const missing = [...(age == null ? ["birthDate"] : []), ...(!person.sex ? ["sex"] : [])];
  if (missing.length) return { missing, age, items: [], total: 0, ok: 0, late: 0, todo: 0, ask: 0 };
  const items = PREVENTIVE_EXAMS.flatMap(exam => {
    const history = records.filter(record => record.exam === exam.id).sort((a, b) => b.date.localeCompare(a.date));
    const last = history[0] || null;
    if (exam.sex && person.sex !== exam.sex) return [];
    const fits = age >= exam.min && age <= (exam.max ?? 200);
    // Outside the usual age, only what a doctor asked to repeat stays on the list.
    if (!fits && !last?.nextDate) return [];
    const due = dueDate(exam, last);
    const undone = exam.optional ? "ask" : "todo";
    const status = !last ? undone : !due ? "ask" : due < today ? "late" : "ok";
    return [{ exam, last, history, due, status, found: foundElsewhere(exam, sources, last) }];
  }).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const count = status => items.filter(item => item.status === status).length;
  return { missing: [], age, items, total: items.length, ok: count("ok"), late: count("late"), todo: count("todo"), ask: count("ask") };
}

export function preventiveSentence(overview) {
  if (overview.missing.length) return "Complete seus dados para ver a lista";
  if (!overview.total) return "Nenhum exame de rotina nesta lista para a idade";
  const parts = [
    overview.late ? plural(overview.late, "vencido", "vencidos") : "",
    overview.todo ? `${overview.todo} por fazer` : "",
    overview.ask ? `${overview.ask} para ver com o médico` : ""
  ].filter(Boolean);
  if (!parts.length) return "Tudo em dia";
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

export function itemSentence({ last, due, status }) {
  if (!last) return "Nenhum exame registrado";
  if (status === "late") return `Venceu em ${monthYear(due)}`;
  if (status === "ok") return `Repetir em ${monthYear(due)}`;
  return `Último em ${monthYear(last.date)}. Combine quando repetir`;
}
