const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const User = require("../models/User");
const { heightLogWith } = require("../services/relatives");
const PasswordReset = require("../models/PasswordReset");
const mailer = require("../services/mailer");
const Profile = require("../models/Profile");
const createToken = require("../utils/createToken");
const { shouldRenew } = require("../utils/createToken");
const { sendSession, wantsCookie, isTrustedBrowserRequest } = require("../utils/browserSession");

function ageFromBirthDate(value, now = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || date > now) return null;
  let years = now.getUTCFullYear() - date.getUTCFullYear();
  const before = now.getUTCMonth() < date.getUTCMonth() || (now.getUTCMonth() === date.getUTCMonth() && now.getUTCDate() < date.getUTCDate());
  if (before) years -= 1;
  return years >= 0 && years <= 120 ? years : null;
}

// Returns the problem with a new password, or "" when it is acceptable.
function passwordProblem(password) {
  if (typeof password !== "string" || !password) return "Informe a nova senha.";
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) return "Use uma senha com pelo menos 8 caracteres e até 72 bytes.";
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) return "Inclua uma letra maiúscula, uma minúscula e um número na senha.";
  return "";
}

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    age: user.age,
    whatsapp: user.whatsapp || "",
    birthDate: user.birthDate || "",
    sex: user.sex || "",
    heightCm: user.heightCm ?? null,
    createdAt: user.createdAt
  };
}

async function register(req, res, next) {
  try {
    if (wantsCookie(req) && !isTrustedBrowserRequest(req)) return res.status(403).json({ message: "Origem não autorizada para sessão no navegador." });
    const { password } = req.body;
    let { age } = req.body;
    // A birth date (YYYY-MM-DD) replaces the age and keeps it correct over time.
    let birthDate = "";
    if (req.body.birthDate != null && req.body.birthDate !== "") {
      birthDate = ageFromBirthDate(req.body.birthDate) == null ? null : req.body.birthDate;
      if (birthDate === null) return res.status(400).json({ message: "Informe uma data de nascimento válida." });
      age = ageFromBirthDate(birthDate);
    }
    const sex = ["female", "male", "na"].includes(req.body.sex) ? req.body.sex : "";
    const heightCm = Number.isFinite(Number(req.body.heightCm)) && Number(req.body.heightCm) >= 30 && Number(req.body.heightCm) <= 260 ? Number(req.body.heightCm) : null;
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

    if (!name || !email || age == null || String(age).trim() === "" || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Nome, idade, e-mail e senha são obrigatórios." });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Informe um e-mail válido." });
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });
    if (req.body.whatsapp != null && typeof req.body.whatsapp !== "string") return res.status(400).json({ message: "Informe um WhatsApp válido." });
    const phone = (req.body.whatsapp || "").replace(/[\s()+-]/g, "");
    if (phone && !/^(?:55)?[1-9][0-9]9[0-9]{8}$/.test(phone)) return res.status(400).json({ message: "Informe um WhatsApp brasileiro com DDD e 9 dígitos." });
    const whatsapp = phone ? `+${phone.length === 11 ? "55" : ""}${phone}` : "";
    const numericAge = typeof age === "boolean" ? NaN : Number(age);
    if (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 120) {
      return res.status(400).json({ message: "Informe uma idade válida entre 0 e 120 anos." });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "Este e-mail já está cadastrado." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      age: numericAge,
      whatsapp,
      birthDate,
      sex,
      heightCm,
      heightLog: heightLogWith([], heightCm),
      pregnant: sex === "female" && req.body.pregnant === true,
      password: hashedPassword
    });

    await Profile.create({ userId: user._id });

    return sendSession(req, res, sanitizeUser(user), createToken(user._id, user.sessionVersion), 201);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Este e-mail já está cadastrado." });
    next(error);
  }
}

async function login(req, res, next) {
  try {
    if (wantsCookie(req) && !isTrustedBrowserRequest(req)) return res.status(403).json({ message: "Origem não autorizada para sessão no navegador." });
    const { password } = req.body;
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

    if (!email || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "E-mail e senha são obrigatórios." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    return sendSession(req, res, sanitizeUser(user), createToken(user._id, user.sessionVersion));
  } catch (error) {
    next(error);
  }
}

async function me(req, res, next) {
  try {
    const profile = await Profile.findOne({ userId: req.user._id });
    const body = { user: sanitizeUser(req.user), profile };
    // Saved (bearer) sessions get a fresh token once a day, so they only expire after a period without use.
    if (req.auth?.bearer && shouldRenew(req.auth.decoded)) {
      res.set("Cache-Control", "no-store");
      body.token = createToken(req.user._id, req.user.sessionVersion);
    }
    return res.json(body);
  } catch (error) {
    next(error);
  }
}

async function logoutEverywhere(req, res, next) {
  try {
    await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
    // Signed out everywhere: no device should keep receiving this account's reminders.
    await require("../models/PushSubscription").deleteMany({ userId: req.user._id });
    res.set("Cache-Control", "no-store");
    return res.status(204).end();
  } catch (error) {
    next(error);
  }
}

const RESET_MINUTES = 30;
const RESET_COOLDOWN_MS = 60 * 1000;
const hashToken = token => crypto.createHash("sha256").update(token).digest("hex");
const RESET_SENT = "Se este e-mail tiver uma conta no MEDSCAN, enviamos um link para criar uma nova senha. Ele vale por 30 minutos e só pode ser usado uma vez. Confira também a caixa de spam.";

function resetEmail(name, url) {
  const first = String(name || "").split(/\s+/)[0] || "olá";
  const text = `Olá, ${first}.\n\nRecebemos um pedido para criar uma nova senha no MEDSCAN. Abra o link abaixo em até ${RESET_MINUTES} minutos:\n\n${url}\n\nO link só funciona uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.\n\nEquipe MEDSCAN`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#10302A;max-width:480px">
<p>Olá, ${first.replace(/[<>&"]/g, "")}.</p>
<p>Recebemos um pedido para criar uma nova senha no <b>MEDSCAN</b>. Toque no botão em até ${RESET_MINUTES} minutos:</p>
<p><a href="${url}" style="display:inline-block;background:#0F8A6A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:bold">Criar nova senha</a></p>
<p style="color:#5E716B;font-size:13px">O link só funciona uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.</p></div>`;
  return { text, html };
}

// Step 1: the person types their e-mail. The answer is the same whether or not
// the account exists, so this cannot be used to find out who uses MEDSCAN.
async function forgotPassword(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ message: "Informe um e-mail válido." });
    const config = mailer.mailConfig();
    if (!config.configured) return res.status(503).json({ code: "EMAIL_NOT_CONFIGURED", message: "A recuperação de senha por e-mail ainda não está disponível. Fale com a equipe do MEDSCAN para recuperar o acesso." });
    const user = await User.findOne({ email }).select("_id name email");
    if (user) {
      const recent = await PasswordReset.findOne({ userId: user._id, usedAt: null, createdAt: { $gt: new Date(Date.now() - RESET_COOLDOWN_MS) } }).select("_id").lean();
      if (!recent) {
        // A new link cancels any earlier one.
        await PasswordReset.deleteMany({ userId: user._id });
        const token = crypto.randomBytes(32).toString("base64url");
        await PasswordReset.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60000) });
        const url = `${config.appUrl}/redefinir-senha/${token}`;
        try {
          await mailer.sendMail({ to: user.email, subject: "Criar nova senha no MEDSCAN", ...resetEmail(user.name, url) }, { config });
        } catch (error) {
          await PasswordReset.deleteMany({ userId: user._id });
          console.error("Falha ao enviar e-mail de recuperação:", error.response?.status || error.message);
          return res.status(502).json({ message: "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos." });
        }
      }
    }
    return res.status(202).json({ message: RESET_SENT });
  } catch (error) { next(error); }
}

// Step 2: the link from the e-mail. The token is spent atomically before the
// password changes, so it works exactly once even with two clicks at the same
// time. Changing the password ends every open session.
async function resetPassword(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const { token, password } = req.body;
    const invalid = () => res.status(400).json({ code: "RESET_INVALID", message: "Este link não vale mais: ele expirou ou já foi usado. Peça um novo em “Esqueci minha senha”." });
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return invalid();
    const weak = passwordProblem(password);
    if (weak) return res.status(400).json({ message: weak });
    const reset = await PasswordReset.findOneAndUpdate({ tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: new Date() } }, { $set: { usedAt: new Date() } }, { returnDocument: "after" });
    if (!reset) return invalid();
    const hashed = await bcrypt.hash(password, 10);
    const updated = await User.updateOne({ _id: reset.userId }, { $set: { password: hashed }, $inc: { sessionVersion: 1 } });
    if (!updated.matchedCount) return invalid();
    await PasswordReset.deleteMany({ userId: reset.userId, _id: { $ne: reset._id } });
    return res.json({ message: "Agora é só entrar com a nova senha. Por segurança, saímos da sua conta em todos os aparelhos." });
  } catch (error) { next(error); }
}

module.exports = {
  forgotPassword,
  resetPassword,
  passwordProblem,
  RESET_MINUTES,
  register,
  login,
  me,
  logoutEverywhere
};
