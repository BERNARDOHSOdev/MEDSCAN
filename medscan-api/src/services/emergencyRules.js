// Rule-based emergency screen that runs BEFORE any AI call.
//
// IMPORTANT: this list is a first draft written by the development team and
// MUST be reviewed by a health professional before real use. It is meant to
// over-warn rather than miss: a match only shows a warning with the 192 call
// button; it is not a diagnosis.
//
// Each rule has a label shown to the person and plain-text patterns. Text is
// compared without accents and in lower case, so write patterns that way.
// Patterns are regular expression sources (no capture groups).
// The app keeps a copy in medscan-app/src/utils/emergencyRules.js, so the
// warning shows on the first message; a test there checks both are the same.
const EMERGENCY_RULES = Object.freeze([
  { id: "chest_pain", label: "Dor ou aperto no peito", patterns: ["(?:dor|dores|aperto|pressao|pontada|pontadas)(?: [a-z]+){0,3} (?:no|do) (?:meu )?peito(?! do pe)", "peito(?: [a-z]+){0,3} (?:doendo|doi|apertado|apertando)", "infarto", "infartando", "enfarte"] },
  { id: "breathing", label: "Falta de ar", patterns: ["falta de ar", "sem ar(?! condicionado)", "dificuldade (?:para|pra|de|em) respirar", "nao (?:consigo|consegue)(?: [a-z]+)? respirar", "nao (?:estou |esta |to |ta )?conseguindo respirar", "sufocando", "sufocado", "labios roxos", "boca roxa"] },
  { id: "stroke", label: "Sinais de AVC", patterns: ["boca torta", "rosto torto", "fala enrolada", "fala arrastada", "nao consigo falar", "nao consegue falar", "fraqueza de um lado", "dormencia de um lado", "um lado do corpo", "avc", "derrame"] },
  { id: "consciousness", label: "Desmaio ou perda de consciência", patterns: ["desmaiou", "desmaiei", "desmaio", "perdeu a consciencia", "perdi a consciencia", "nao acorda", "inconsciente", "desacordado"] },
  { id: "seizure", label: "Convulsão", patterns: ["convulsao", "convulsionando", "convulsionou", "ataque epiletico", "crise convulsiva"] },
  { id: "bleeding", label: "Sangramento intenso", patterns: ["sangramento intenso", "sangramento forte", "sangrando muito", "sangue que nao para", "vomitando sangue", "vomito com sangue", "tossindo sangue"] },
  { id: "anaphylaxis", label: "Reação alérgica grave", patterns: ["garganta fechando", "garganta inchada", "lingua inchada", "inchaco na garganta", "anafilaxia", "choque anafilatico"] },
  { id: "self_harm", label: "Risco de se machucar", patterns: ["quero morrer", "vontade de morrer", "nao (?:quero|aguento)(?: mais)? viver(?: mais)?", "me matar", "suicidio", "suicidar", "tirar minha vida", "acabar com minha vida", "me machucar"] },
  { id: "poisoning", label: "Intoxicação ou overdose", patterns: ["overdose", "envenenamento", "envenenado", "tomei muitos comprimidos", "tomou muitos comprimidos", "bebeu veneno", "ingeriu produto de limpeza"] }
]);

// "sem dor no peito", "não desmaiou" and "não estou com dor no peito" are not
// signs; "não melhora, dor no peito" is.
const NEGATION = /\b(?:(?:sem|nega|negou)(?: [a-z]+)?|(?:nao|nunca|nem)(?: (?:estou|esta|to|ta|tenho|tem|tive|teve|sinto|sente|senti|sentiu|ha|houve)(?: (?:com|mais|nenhuma?|de|a)){0,2})?) $/;

function normalize(text) {
  return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ");
}

function matches(text, pattern) {
  const expression = new RegExp(`(^|[^a-z])(?:${pattern})(?![a-z])`, "g");
  for (const found of text.matchAll(expression)) {
    const start = found.index + found[1].length;
    // "sem dor no peito" or "não desmaiou" should not trigger the warning.
    if (!NEGATION.test(text.slice(Math.max(0, start - 40), start))) return true;
  }
  return false;
}

function detectEmergency(text) {
  const normalized = normalize(text);
  if (!normalized.trim()) return null;
  const found = EMERGENCY_RULES.filter(rule => rule.patterns.some(pattern => matches(normalized, pattern)));
  if (!found.length) return null;
  return { ruleIds: found.map(rule => rule.id), signs: found.map(rule => rule.label), selfHarm: found.some(rule => rule.id === "self_harm") };
}

function emergencyResult(emergency) {
  const signs = emergency.signs.join(", ").toLowerCase();
  const selfHarm = emergency.selfHarm ? " Se você está pensando em tirar a própria vida, o CVV atende 24 horas pelo 188 ou em cvv.org.br." : "";
  return {
    source: "emergency-rules",
    emergency: { ...emergency, phone: "192" },
    possibleCondition: "Possível situação de emergência",
    riskLevel: "Alto",
    confidence: 0,
    recommendation: `Seu relato menciona ${signs}. Ligue agora para o SAMU (192) ou vá ao pronto-socorro mais próximo. Não espere a resposta do aplicativo.${selfHarm}`,
    report: {
      summary: "O relato foi verificado por regras de segurança antes de qualquer análise por IA e foi encontrado um possível sinal de emergência.",
      nextSteps: ["Ligue para o SAMU (192) ou peça para alguém ligar.", "Se puder, fique com alguém por perto e não dirija.", "Tenha em mãos a lista de remédios e alergias da pessoa."],
      redFlags: emergency.signs,
      whenToSeekCare: "Agora. Sinais como estes precisam de avaliação imediata.",
      limitations: "Este aviso vem de uma lista de palavras e não de uma avaliação médica. Ele pode aparecer mesmo quando não há emergência. Em dúvida, ligue 192. Nenhum dado deste relato foi enviado à IA."
    }
  };
}

module.exports = { EMERGENCY_RULES, detectEmergency, emergencyResult, normalize };
