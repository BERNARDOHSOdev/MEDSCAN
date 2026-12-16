const e = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const day = value => { const [y, m, d] = String(value).slice(0, 10).split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const num = value => typeof value === "number" ? value.toLocaleString("pt-BR", { maximumFractionDigits: 3 }) : String(value);
const TRENDS = { better: "melhorou", worse: "piorou", same: "igual" };

// Printable page of "what changed since the last appointment".
export function consultationChangesHtml(data) {
  const rows = (items, render) => items.map(render).join("");
  const section = (title, body) => body ? `<h2>${e(title)}</h2>${body}` : "";
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>MEDSCAN · O que mudou</title><style>
  body{font-family:Segoe UI,Arial,sans-serif;color:#173D36;margin:32px;line-height:1.45}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px;color:#075E52;border-bottom:1px solid #E3EEE9;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;font-size:13px}td{padding:6px 4px;border-bottom:1px solid #EEF4F1;vertical-align:top}td.r{text-align:right;white-space:nowrap}.m{color:#5E716B;font-size:12px}p{font-size:13px;margin:4px 0}
  </style></head><body>
  <h1>${e(data.person.name)}${data.person.age != null ? ` <span class="m">· ${e(data.person.age)} anos</span>` : ""}</h1>
  <p class="m">O que mudou desde ${e(day(data.since))}${data.lastAppointment ? ` (última consulta: ${e(data.lastAppointment.name)})` : ""} · gerado em ${e(new Date().toLocaleString("pt-BR"))}</p>
  ${section("Sinais vitais", data.vitals.length ? `<table>${rows(data.vitals, v => `<tr><td>${e(v.label)}<div class="m">${e(v.count)} medições</div></td><td class="r">${v.before ? `${e(num(v.before.value))} → ` : ""}<b>${e(num(v.now.value))}</b> ${e(v.unit)}</td></tr>`)}</table>` : "")}
  ${section("Exames", data.labs.length ? `<table>${rows(data.labs, l => `<tr><td>${e(l.name)}<div class="m">${e(day(l.latest.date))}${l.previous ? ` · antes ${e(num(l.previous.value))} em ${e(day(l.previous.date))}` : ""}${l.referenceMin != null || l.referenceMax != null ? ` · ref. do laudo ${e(l.referenceMin != null && l.referenceMax != null ? `${num(l.referenceMin)} a ${num(l.referenceMax)}` : l.referenceMax != null ? `até ${num(l.referenceMax)}` : `a partir de ${num(l.referenceMin)}`)}` : ""}</div></td><td class="r"><b>${e(num(l.latest.value))}</b> ${e(l.unit)}</td></tr>`)}</table>` : "")}
  ${section("Sintomas", data.symptoms.length ? `<table>${rows(data.symptoms, s => `<tr><td>${e(s.symptom)}<div class="m">${e(s.count)} registros${s.trend ? ` · ${e(TRENDS[s.trend])}` : ""}</div></td><td class="r">${s.previous ? `${e(s.previous.intensity)} → ` : ""}<b>${e(s.latest.intensity)}</b>/10</td></tr>`)}</table>` : "")}
  ${section("Medicamentos", [...data.medications.started.map(m => `<p>Começou ${e(m.name)} ${e(m.dose)} em ${e(day(m.startDate))}</p>`), ...data.medications.ended.map(m => `<p>${m.status === "paused" ? "Pausou" : "Terminou"} ${e(m.name)} em ${e(day(m.endDate))}</p>`)].join(""))}
  ${section("Alergias novas", rows(data.allergies, a => `<p>${e(a.name)}${a.reaction ? ` · ${e(a.reaction)}` : ""}</p>`))}
  ${section("Ciclo menstrual", data.cycle?.lastStart ? `<p>Última menstruação em ${e(day(data.cycle.lastStart))}${data.cycle.averageCycle ? `, ciclo médio de ${e(data.cycle.averageCycle)} dias` : ""}.</p>` : "")}
  ${section("Perguntas para a consulta", data.nextAppointment?.questions ? `<p>${e(data.nextAppointment.questions).replace(/\n/g, "<br>")}</p>` : "")}
  <p class="m" style="margin-top:28px">Registros feitos pelo paciente no MEDSCAN, sem verificação. Não substituem avaliação profissional.</p>
  </body></html>`;
}
