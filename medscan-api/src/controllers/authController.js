const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Profile = require("../models/Profile");
const createToken = require("../utils/createToken");
const { shouldRenew } = require("../utils/createToken");
const { sendSession, wantsCookie, isTrustedBrowserRequest } = require("../utils/browserSession");

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    age: user.age,
    whatsapp: user.whatsapp || "",
    createdAt: user.createdAt
  };
}

async function register(req, res, next) {
  try {
    if (wantsCookie(req) && !isTrustedBrowserRequest(req)) return res.status(403).json({ message: "Origem não autorizada para sessão no navegador." });
    const { age, password } = req.body;
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

    if (!name || !email || age == null || String(age).trim() === "" || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Nome, idade, e-mail e senha são obrigatórios." });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Informe um e-mail válido." });
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) return res.status(400).json({ message: "Use uma senha com pelo menos 8 caracteres e até 72 bytes." });
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) return res.status(400).json({ message: "Inclua uma letra maiúscula, uma minúscula e um número na senha." });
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
    res.set("Cache-Control", "no-store");
    return res.status(204).end();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  me,
  logoutEverywhere
};
