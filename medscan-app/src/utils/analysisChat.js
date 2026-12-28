// Conversation flow of the AI analysis screen. The chat is derived from the
// saved draft, so reopening the screen restores the same conversation.
//
// Before the answer the draft holds the report (symptoms, duration, context).
// After it, `turns` keeps the rest of the conversation in order:
//   { card: analysis }   an orientation, first or updated
//   { q, a }             a question from the AI and its reply ("" = skipped)
//   { me: text }         something the person added on their own
import { detectEmergency } from "./emergencyRules.js";

export const CHAT_STEPS = ["duration", "context"];
export const MAX_QUESTIONS = 3;
export const MAX_ADDITION = 4000;

export const STEP_PROMPTS = {
  describe: "Oi! Como você está? Escolha como quer começar ou me conte aqui embaixo.",
  duration: "Entendi. Há quanto tempo isso começou?",
  context: "Quer contar mais alguma coisa? Idade, doenças, remédios, alergias, gestação ou o que melhora e piora.",
  done: "Pronto, já tenho o que preciso."
};

export const STEP_CHIPS = {
  duration: ["Começou hoje", "Alguns dias", "Mais de 1 semana"],
  context: []
};

export function nextChatStep(value = {}) {
  if (!String(value.symptoms || "").trim() && !value.selectedImage && !value.vital) return "describe";
  const skipped = value.skipped || [];
  for (const step of CHAT_STEPS) {
    if (!String(value[step] || "").trim() && !skipped.includes(step)) return step;
  }
  return "done";
}

const cardIndex = turns => turns.reduce((last, turn, index) => turn.card ? index : last, -1);

// Where the conversation is: "intake" before the answer, "ask" while the AI is
// asking, "idle" when it is up to the person to go on.
export function chatState(value = {}) {
  const turns = Array.isArray(value.turns) ? value.turns : [];
  const last = cardIndex(turns);
  if (last < 0) return { phase: "intake", analysis: null, questions: [], index: 0, since: [] };
  const analysis = turns[last].card;
  const result = analysis.result || analysis;
  const report = result.report || {};
  const options = Array.isArray(report.questionOptions) ? report.questionOptions : [];
  const list = result.emergency || !Array.isArray(report.questionsForClinician) ? [] : report.questionsForClinician.filter(item => typeof item === "string" && item.trim());
  const questions = list.slice(0, MAX_QUESTIONS).map((text, index) => ({
    text,
    // Options only when there is one entry per question, so none is misplaced.
    options: options.length === list.length ? String(options[index] || "").split("|").map(item => item.trim()).filter(Boolean).slice(0, 4) : []
  }));
  const since = turns.slice(last + 1);
  const index = since.filter(turn => turn.q).length;
  return { phase: value.asking && index < questions.length ? "ask" : "idle", analysis, questions, index, since };
}

// Text of the complement sent to the AI. Answers keep the number of the question.
export function pendingAddition(value = {}) {
  let number = 0;
  return chatState(value).since.map(turn => {
    if (turn.me) return turn.me;
    number += 1;
    return turn.a ? `${number} — ${turn.a}` : "";
  }).filter(Boolean).join("\n");
}

function answerPatch(value, reply) {
  const { questions, index } = chatState(value);
  const next = { turns: [...value.turns, { q: questions[index].text, a: reply }] };
  if (index + 1 < questions.length) return next;
  // Last question: send, unless every one of them was skipped.
  return { ...next, asking: false, autoSend: Boolean(pendingAddition({ ...value, ...next })) };
}

// What a typed message means at the current point of the conversation.
export function chatPatch(value = {}, text = "") {
  const clean = String(text).trim();
  if (!clean) return null;
  const { phase } = chatState(value);
  if (phase === "ask") return answerPatch(value, clean);
  if (phase === "idle") return { turns: [...value.turns, { me: clean }], autoSend: true };
  const step = nextChatStep(value);
  if (step === "describe") return { symptoms: clean };
  if (step === "duration") return { duration: clean, ...(value.skipped?.includes("context") ? { autoSend: true } : {}) };
  if (step === "context") return { context: clean, autoSend: true };
  const more = [value.context, clean].filter(Boolean).join("\n");
  return { context: more };
}

export function skipPatch(value = {}) {
  const { phase } = chatState(value);
  if (phase === "ask") return answerPatch(value, "");
  if (phase === "idle") return null;
  const step = nextChatStep(value);
  if (!CHAT_STEPS.includes(step)) return null;
  return { skipped: [...(value.skipped || []), step], ...(step === "context" ? { autoSend: true } : {}) };
}

// A new orientation arrived. The AI asks on its own only after the first one.
export function cardPatch(value = {}, analysis) {
  const turns = [...(value.turns || []), { card: analysis }];
  const first = turns.filter(turn => turn.card).length === 1;
  return { turns, asking: first && chatState({ turns }).questions.length > 0, autoSend: false, status: "editing" };
}

// Emergency signs in what the person wrote that they have not dismissed yet.
export function chatEmergency(value = {}) {
  const dismissed = value.dismissed || [];
  const own = value.resumed ? [] : [value.symptoms, value.duration, value.context];
  const texts = [...own, ...(value.turns || []).map(turn => turn.me || (turn.q ? (/^\s*sim\b/i.test(turn.a) ? `${turn.q} ${turn.a}` : turn.a) : ""))];
  const found = texts.map(detectEmergency).filter(Boolean);
  const pairs = found.flatMap(item => item.ruleIds.map((id, index) => [id, item.signs[index]])).filter(([id]) => !dismissed.includes(id));
  if (!pairs.length) return null;
  const unique = [...new Map(pairs)];
  return { ruleIds: unique.map(([id]) => id), signs: unique.map(([, sign]) => sign), selfHarm: unique.some(([id]) => id === "self_harm") };
}

const FINISHED_AFTER = 2 * 60 * 60 * 1000;
// A conversation that already got its answer opens as a new one later on. What
// was written and not sent is always kept.
export function finishedChat(value = {}, now = Date.now()) {
  return cardIndex(value.turns || []) >= 0 && !pendingAddition(value) && now - (Date.parse(value.updatedAt) || 0) > FINISHED_AFTER;
}

// Go on with an orientation that was already saved in the record.
export function resumedChat(analysis) {
  const result = analysis.result || {};
  return { ...cardPatch({}, analysis), resumed: true, dismissed: result.emergencyNotice?.ruleIds || [] };
}
