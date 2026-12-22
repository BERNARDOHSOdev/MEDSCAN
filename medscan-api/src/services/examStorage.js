// Private storage for exam files. In production it is any S3-compatible bucket
// (Backblaze B2 is the one documented in docs/ARQUIVOS-DE-EXAMES.md). The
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
  if (setting("EXAM_S3_ENDPOINT") && setting("EXAM_S3_BUCKET") && setting("EXAM_S3_KEY_ID") && setting("EXAM_S3_KEY")) return "s3";
  return setting("EXAM_STORAGE") === "local" ? "local" : null;
}

// Backblaze checks the region in the signature: s3.us-east-005.backblazeb2.com.
const region = () => setting("EXAM_S3_ENDPOINT").match(/\bs3\.([a-z0-9-]+)\.backblazeb2\.com/)?.[1] || "auto";

function client() {
  const id = setting("EXAM_S3_KEY_ID"), secret = setting("EXAM_S3_KEY");
  const zone = region();
  if (!cached || cached.id !== id || cached.secret !== secret || cached.zone !== zone) cached = { id, secret, zone, aws: new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region: zone, retries: 2 }) };
  return cached.aws;
}

function unavailable(message = "Não foi possível acessar os arquivos agora. Tente de novo em instantes.") {
  return Object.assign(new Error(message), { status: 503 });
}

function objectUrl(key) {
  // Accepts the endpoint with or without https:// (the Backblaze panel shows it
  // without) and with or without the bucket at the end.
  const bucket = setting("EXAM_S3_BUCKET");
  const base = setting("EXAM_S3_ENDPOINT").replace(/^(?!https?:\/\/)/, "https://").replace(/\/+$/, "").replace(new RegExp(`/${bucket.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
  return `${base}/${bucket}/${key}`;
}

async function request(key, options, query = "") {
  let response;
  try { response = await client().fetch(objectUrl(key) + query, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) }); }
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
    // Backblaze keeps every version, and a plain DELETE only hides the file.
    // Deleting by version id erases it. A retried upload may leave more than one.
    for (let i = 0; i < 10; i++) {
      const head = await request(key, { method: "HEAD" });
      if (head.status === 404) return;
      const version = head.headers.get("x-amz-version-id");
      const response = await request(key, { method: "DELETE" }, version ? `?versionId=${encodeURIComponent(version)}` : "");
      await response.body?.cancel().catch(() => {});
      if (!version) return;
    }
    throw unavailable();
  }
};

module.exports = storage;
