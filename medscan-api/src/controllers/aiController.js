const Analysis = require("../models/Analysis");
const { analyzeMedicalData } = require("../services/aiService");
const { resolveAnalysisContext } = require("../services/analysisContext");
const { personInfo } = require("../services/people");
const { aiPersonProfile } = require("../services/relatives");
const guards = require("../services/aiGuards");
const { detectEmergency, emergencyResult } = require("../services/emergencyRules");
const fs = require("fs/promises");

function blocked(status, message, code) {
  return Object.assign(new Error(message), { status, code });
}

async function analyze(req, res, next) {
  try {
    const context = await resolveAnalysisContext(req.user, req.body);
    const { symptoms } = context;
    const { type } = req.body;
    const file = req.file;
    const analysisType = type || (file ? "image" : "symptoms");
    const imageUrl = file ? `/uploads/${file.filename}` : "";

    // Safety first: emergency rules run before consent, quota or any AI call,
    // so a person describing an emergency is never blocked or kept waiting.
    const detected = detectEmergency(symptoms);
    // The chat already showed the 192 warning and the person said it is not an
    // emergency: answer, but keep the signs visible in the result.
    const dismissed = detected && req.body.emergencyDismissed === "true" ? detected : null;
    const emergency = dismissed ? null : detected;
    if (!emergency) {
      if (!await guards.hasAiConsent(req.user._id)) throw blocked(403, "Para usar a análise por IA, aceite antes o envio dos dados ao serviço de IA.", "AI_CONSENT_REQUIRED");
      const quota = await guards.consumeAiQuota(String(req.user._id)).catch(() => { throw blocked(503, "O controle de uso da IA está indisponível. Tente novamente mais tarde."); });
      if (!quota.allowed) {
        res.set?.("Retry-After", String(quota.retryAfterSeconds));
        throw blocked(429, `Você atingiu o limite de ${quota.limit} análises por IA em 24 horas. Tente novamente amanhã. Em caso de urgência, ligue 192.`, "AI_QUOTA_EXCEEDED");
      }
    }

    const person = emergency ? null : aiPersonProfile(await personInfo(req.user, context.monitoredPersonId || "self").catch(() => null));
    const result = emergency ? emergencyResult(emergency) : await analyzeMedicalData({
      symptoms,
      person,
      dismissedEmergency: dismissed,
      followUpContext: context.followUpContext,
      image: file
        ? {
            filename: file.filename,
            mimetype: file.mimetype,
            path: file.path
          }
        : null
    });

    if (dismissed) result.emergencyNotice = dismissed;

    const analysis = await Analysis.create({
      userId: req.user._id,
      ...context,
      type: analysisType,
      symptoms,
      imageUrl,
      privateUploadOwner: file ? req.user._id : null,
      result,
      possibleCondition: result.possibleCondition,
      riskLevel: result.riskLevel,
      confidence: result.confidence,
      recommendation: result.recommendation
    });

    return res.status(201).json({
      analysis,
      disclaimer:
        "Esta análise não substitui uma consulta médica. Em caso de urgência, procure atendimento imediatamente."
    });
  } catch (error) {
    if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});
    next(error);
  }
}

module.exports = {
  analyze,
  async getConsent(req, res, next) {
    try {
      return res.json({ consent: await guards.getAiConsent(req.user._id), providers: guards.activeAiProviders(), version: guards.AI_CONSENT_VERSION });
    } catch (error) { next(error); }
  },
  async setConsent(req, res, next) {
    try {
      const consent = await guards.setAiConsent(req.user._id, req.method !== "DELETE");
      return res.json({ consent, providers: guards.activeAiProviders(), version: guards.AI_CONSENT_VERSION });
    } catch (error) { next(error); }
  }
};
