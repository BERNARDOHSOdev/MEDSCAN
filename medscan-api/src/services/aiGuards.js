const Profile = require("../models/Profile");
const { createMongoStore } = require("../middleware/authRateLimit");

// Bump when the consent text changes in a way that needs a new agreement.
const AI_CONSENT_VERSION = 1;

// Names of the AI services that may receive the person's data, following the
// same environment switches used by aiService.
function activeAiProviders(env = process.env) {
  return [
    "Google (Gemini)",
    ...(env.GROQ_FALLBACK_ENABLED === "true" && env.GROQ_API_KEY?.trim() ? ["Groq"] : []),
    ...(env.MISTRAL_FALLBACK_ENABLED === "true" && env.MISTRAL_API_KEY?.trim() ? ["Mistral AI"] : []),
    ...(env.OPENROUTER_FALLBACK_ENABLED === "true" && env.OPENROUTER_API_KEY?.trim() ? ["OpenRouter"] : []),
    ...(env.COHERE_FALLBACK_ENABLED === "true" && env.COHERE_API_KEY?.trim() ? ["Cohere"] : [])
  ];
}

async function getAiConsent(userId) {
  const profile = await Profile.findOne({ userId }).lean();
  const consent = profile?.aiConsent;
  return consent?.acceptedAt && consent.version === AI_CONSENT_VERSION ? consent : null;
}

async function hasAiConsent(userId) {
  return Boolean(await getAiConsent(userId));
}

async function setAiConsent(userId, accepted) {
  const aiConsent = accepted ? { acceptedAt: new Date(), version: AI_CONSENT_VERSION, providers: activeAiProviders() } : null;
  await Profile.findOneAndUpdate({ userId }, { $set: { aiConsent }, $setOnInsert: { userId } }, { upsert: true });
  return aiConsent;
}

// Per-account usage limit for the AI route, so a single account cannot drive
// the provider bill up. Counts live in MongoDB so every API instance shares them.
function createAiQuota({ limit = Number(process.env.AI_DAILY_LIMIT) || 20, windowMs = 24 * 60 * 60 * 1000, now = Date.now, store } = {}) {
  let usedStore = store;
  return async function consume(userId) {
    usedStore ||= createMongoStore(() => require("mongoose").connection.db.collection("ai_usage_limits"));
    const time = now();
    const bucket = Math.floor(time / windowMs);
    const reset = (bucket + 1) * windowMs;
    const entry = await usedStore.increment(`${bucket}:${userId}`, new Date(reset));
    if (!entry || typeof entry.count !== "number") throw new Error("Contador de uso indisponível");
    return { allowed: entry.count <= limit, limit, retryAfterSeconds: Math.max(1, Math.ceil((reset - time) / 1000)) };
  };
}

const guards = { AI_CONSENT_VERSION, activeAiProviders, getAiConsent, hasAiConsent, setAiConsent, createAiQuota, consumeAiQuota: createAiQuota() };
module.exports = guards;
