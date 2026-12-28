// The AI writes list items as "Nome curto: explicação". Splits them so the
// screen can highlight the name. Older records may be plain sentences.
export function splitLead(item) {
  const text = typeof item === "string" ? item.trim() : [item?.label, item?.text].filter(Boolean).join(": ");
  const match = /^([^:.\n]{2,48}):\s+(\S[\s\S]*)$/.exec(text);
  return match ? { lead: match[1], text: match[2] } : { lead: "", text };
}

export const textLines = value => String(value || "").split(/\n+/).map(line => line.trim()).filter(Boolean);

const RISKS = { Baixo: "Prioridade baixa", Moderado: "Prioridade moderada", Alto: "Prioridade alta" };
export const riskText = risk => RISKS[risk] || "Prioridade a esclarecer";

// Warning signs in one sentence, for the card in the chat.
export function joinSigns(items = []) {
  const list = items.map(item => splitLead(item)).map(({ lead, text }) => (lead ? `${lead}: ${text}` : text).replace(/[.;\s]+$/, "")).filter(Boolean);
  return list.length ? `${list.map((item, index) => index && !/^[A-ZÀ-Ú]{2}/.test(item) ? item.charAt(0).toLowerCase() + item.slice(1) : item).join("; ")}.` : "";
}

const ADDED = "\n\nInformações adicionais fornecidas agora:\n";
// What the person reported, with each short answer beside its question.
export function reportedLines(analysis = {}) {
  const lines = textLines(String(analysis.symptoms || "").split(ADDED)[0]);
  for (const round of analysis.followUpContext || []) {
    for (const line of textLines(round.answer)) {
      const match = /^(\d+)\s*[—–.:)-]\s*(.+)$/.exec(line);
      const question = match && round.questions?.[Number(match[1]) - 1];
      lines.push(question ? `${question} ${match[2]}` : line);
    }
  }
  return lines;
}
