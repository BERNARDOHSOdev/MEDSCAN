import { displayDate } from "./careRecords.js";
import { vaccineOverview } from "./vaccination.js";

const e = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));

// Printable personal vaccine card: doses received and the next ones.
export function vaccineCardHtml({ personName, age, records, today }) {
  const vaccines = records.filter(item => item.kind === "vaccine" && !item.archived);
  const received = vaccines.filter(item => item.status === "administered").sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const { pending } = vaccineOverview(records, today);
  const date = value => value ? e(displayDate(value)) : "—";
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>MEDSCAN · Carteira de vacinação</title><style>
  body{font-family:Segoe UI,Arial,sans-serif;color:#173D36;margin:32px;line-height:1.45}h1{font-size:22px;margin:0}h2{font-size:15px;margin:24px 0 6px;color:#075E52;border-bottom:1px solid #E3EEE9;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;font-size:11px;color:#5E716B;text-transform:uppercase;letter-spacing:.6px;padding:6px 4px;border-bottom:1px solid #E3EEE9}td{padding:7px 4px;border-bottom:1px solid #EEF4F1;vertical-align:top}.m{color:#5E716B;font-size:12px}
  </style></head><body>
  <h1>Carteira de vacinação pessoal</h1>
  <p class="m">${e(personName)}${Number.isInteger(age) ? ` · ${e(age)} anos` : ""} · gerada em ${e(displayDate(today))}</p>
  <h2>Doses registradas</h2>
  ${received.length ? `<table><tr><th>Vacina</th><th>Dose</th><th>Data</th><th>Lote</th><th>Local</th></tr>${received.map(item => `<tr><td>${e(item.name)}</td><td>${e(item.dose || "—")}</td><td>${date(item.date)}</td><td>${e(item.lot || "—")}</td><td>${e(item.location || "—")}</td></tr>`).join("")}</table>` : `<p class="m">Nenhuma dose registrada.</p>`}
  ${pending.length ? `<h2>Próximas doses</h2><table><tr><th>Vacina</th><th>Data</th><th>Situação</th></tr>${pending.map(({ record, status }) => `<tr><td>${e(record.name)}</td><td>${date(status.due)}</td><td>${e(status.label)}</td></tr>`).join("")}</table>` : ""}
  <p class="m" style="margin-top:28px">Registro pessoal feito no MEDSCAN, sem verificação. Não substitui a carteira oficial de vacinação nem o Meu SUS Digital.</p>
  </body></html>`;
}
