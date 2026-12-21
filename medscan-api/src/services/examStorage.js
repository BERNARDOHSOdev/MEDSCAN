// Private storage for exam files. In production it is any S3-compatible bucket
// (Cloudflare R2 is the one documented in docs/ARQUIVOS-DE-EXAMES.md). The
// bucket is never public: every byte goes through the API, which checks the
// owner first. EXAM_STORAGE=local keeps files on disk, for development only,
// because the disk of a free Render service is erased on every restart.
const fs = require("fs/promises");
const path = require("path");
const { AwsClient } = require("aws4fetch");

const localDir = () => process.env.EXAM_STORAGE_DIR || path.join(__dirname, "..", "..", "uploads", "exames");
const setting = name => (process.env[name] || "").trim();
const TIMEOUT_MS = 45000;
let cached = null;

function mode() {
  if (setting("R2_ENDPOINT") && setting("R2_BUCKET") && setting("R2_ACCESS_KEY_ID") && setting("R2_SECRET_ACCESS_KEY")) return "s3";
  return setting("EXAM_STORAGE") === "local" ? "local" : null;
}

function client() {
  const id = setting("R2_ACCESS_KEY_ID"), secret = setting("R2_SECRET_ACCESS_KEY");
  if (!cached || cached.id !== id || cached.secret !== secret) cached = { id, secret, aws: new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region: "auto", retries: 2 }) };
  return cached.aws;
}

function unavailable(message = "Não foi possível acessar os arquivos agora. Tente de novo em instantes.") {
  return Object.assign(new Error(message), { status: 503 });
}

function objectUrl(key) {
  // Accepts the endpoint with or without the bucket at the end, which is how
  // the Cloudflare panel shows it.
  const bucket = setting("R2_BUCKET");
  const base = setting("R2_ENDPOINT").replace(/\/+$/, "").replace(new RegExp(`/${bucket.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
  return `${base}/${bucket}/${key}`;
}

async function request(key, options) {
  let response;
  try { response = await client().fetch(objectUrl(key), { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (error) { console.error("Armazenamento de exames:", error.message); throw unavailable(); }
  if (response.ok || (response.status === 404 && options.method !== "PUT")) return response;
  console.error("Armazenamento de exames respondeu", response.status);
  await response.body?.cancel().catch(() => {});
  throw unavailable();
}

function localPath(key) {
  const root = path.resolve(localDir()), file = path.resolve(root, key);
  if (!file.startsWith(root + path.sep)) throw unavailable();
  return file;
}

const storage = {
  mode,
  enabled: () => mode() !== null,

  async put(key, buffer, mime) {
    if (mode() === "local") {
      await fs.mkdir(path.dirname(localPath(key)), { recursive: true });
      return fs.writeFile(localPath(key), buffer);
    }
    if (mode() !== "s3") throw unavailable();
    const response = await request(key, { method: "PUT", body: buffer, headers: { "Content-Type": mime } });
    await response.body?.cancel().catch(() => {});
  },

  // Buffer with the file, or null when it does not exist.
  async get(key) {
    if (mode() === "local") return fs.readFile(localPath(key)).catch(error => { if (error.code === "ENOENT") return null; throw error; });
    if (mode() !== "s3") throw unavailable();
    const response = await request(key, { method: "GET" });
    if (response.status === 404) { await response.body?.cancel().catch(() => {}); return null; }
    return Buffer.from(await response.arrayBuffer());
  },

  // Removing something that is already gone is a success.
  async remove(key) {
    if (mode() === "local") return fs.unlink(localPath(key)).catch(error => { if (error.code !== "ENOENT") throw error; });
    if (mode() !== "s3") throw unavailable();
    const response = await request(key, { method: "DELETE" });
    await response.body?.cancel().catch(() => {});
  }
};

module.exports = storage;
