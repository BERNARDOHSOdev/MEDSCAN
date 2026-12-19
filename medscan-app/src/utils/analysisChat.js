// Conversation flow of the AI analysis screen. The chat is derived from the
// saved draft, so reopening the screen restores the same conversation.
export const CHAT_STEPS = ["duration", "intensity", "context"];

export const STEP_PROMPTS = {
  describe: "Me conta o que está acontecendo. Você também pode enviar um exame ou uma imagem.",
  duration: "Entendi. Há quanto tempo isso começou?",
  intensity: "E como está a intensidade?",
  context: "Quer contar mais alguma coisa? Idade, doenças, remédios, alergias, gestação ou o que melhora e piora.",
  done: "Pronto, já tenho o que preciso. Posso gerar a orientação?"
};

export const STEP_CHIPS = {
  duration: ["Começou hoje", "Alguns dias", "Mais de 1 semana"],
  intensity: ["Leve", "Moderada", "Intensa"],
  context: []
};

export function nextChatStep(value = {}) {
  if (!String(value.symptoms || "").trim() && !value.selectedImage) return "describe";
  const skipped = value.skipped || [];
  for (const step of CHAT_STEPS) {
    if (!String(value[step] || "").trim() && !skipped.includes(step)) return step;
  }
  return "done";
}

// What a typed message means at the current point of the conversation.
export function chatPatch(value = {}, text = "") {
  const clean = String(text).trim();
  if (!clean) return null;
  const step = nextChatStep(value);
  if (step === "describe") return { symptoms: clean };
  if (step === "duration" || step === "intensity" || step === "context") return { [step]: clean };
  const more = [value.context, clean].filter(Boolean).join("\n");
  return { context: more };
}

export function skipPatch(value = {}) {
  const step = nextChatStep(value);
  if (!CHAT_STEPS.includes(step)) return null;
  return { skipped: [...(value.skipped || []), step] };
}
