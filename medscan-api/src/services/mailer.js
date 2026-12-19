const axios = require("axios");

// Sends transactional e-mail through Resend (https://resend.com), over its
// HTTPS API, so no SMTP library is needed. Without RESEND_API_KEY, MAIL_FROM
// and APP_PUBLIC_URL the features that need e-mail say they are unavailable
// instead of pretending to send anything.
function mailConfig(env = process.env) {
  const apiKey = (env.RESEND_API_KEY || "").trim();
  const from = (env.MAIL_FROM || "").trim();
  const appUrl = (env.APP_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const missing = [!apiKey && "RESEND_API_KEY", !from && "MAIL_FROM", !/^(https:\/\/[^\s/]+|http:\/\/localhost(:\d+)?$)/.test(appUrl) && "APP_PUBLIC_URL"].filter(Boolean);
  return { configured: missing.length === 0, missing, apiKey, from, appUrl };
}

async function sendMail({ to, subject, text, html }, { config = mailConfig(), http = axios } = {}) {
  if (!config.configured) throw new Error(`E-mail não configurado: falta ${config.missing.join(", ")}`);
  await http.post("https://api.resend.com/emails", { from: config.from, to: [to], subject, text, html }, {
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    timeout: 10000
  });
}

module.exports = { mailConfig, sendMail };
