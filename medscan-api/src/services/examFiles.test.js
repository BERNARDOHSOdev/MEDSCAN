const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const exams = require("./examFiles");
const storage = require("./examStorage");

const pdf = { buffer: Buffer.from("%PDF-1.7 conteudo") };
const jpg = { buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) };

test("only one PDF or up to ten photos are accepted, by content and not by name", () => {
  assert.equal(exams.checkFiles([pdf]).format, "pdf");
  const photos = exams.checkFiles([jpg, jpg], jpg);
  assert.equal(photos.format, "photo"); assert.equal(photos.pages.length, 2); assert.equal(photos.thumb.mime, "image/jpeg");
  for (const files of [[], [pdf, pdf], [pdf, jpg], Array(11).fill(jpg), [{ buffer: Buffer.from("<html>"), mimetype: "image/png" }]]) assert.throws(() => exams.checkFiles(files), { status: 400 });
  assert.throws(() => exams.checkFiles([pdf], pdf), { status: 400 });
});

test("details are validated and grouped by name without accents", () => {
  const base = { name: " Colesterol  e frações ", type: "blood", date: "2026-10-22", lab: "" };
  assert.deepEqual(exams.cleanDetails(base, "2026-12-21"), { name: "Colesterol e frações", key: "colesterol e fracoes", type: "blood", date: "2026-10-22", lab: "" });
  for (const change of [{ name: " " }, { name: "x".repeat(121) }, { type: "outro" }, { date: "2026-02-30" }, { date: "2027-01-10" }, { lab: { $gt: "" } }]) assert.throws(() => exams.cleanDetails({ ...base, ...change }, "2026-12-21"), { status: 400 });
});

test("the app never receives storage keys", () => {
  const shown = JSON.stringify(exams.view({ _id: "1", name: "TSH", pages: [{ key: "exames/secreto.pdf" }], thumb: { key: "exames/mini.jpg" } }));
  assert.ok(!shown.includes("exames/"));
});

test("storage signs requests, keeps the bytes and tolerates missing objects", async () => {
  // Like Backblaze: every upload is a version and a DELETE without id only hides.
  const objects = new Map(), seen = [];
  let next = 1;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk)).on("end", () => {
      seen.push({ method: req.method, auth: req.headers.authorization || "", length: req.headers["content-length"], type: req.headers["content-type"] });
      if (req.url.includes("quebrado")) { res.statusCode = 403; return res.end("<Error/>"); }
      const url = new URL(req.url, "http://s3"), versions = objects.get(url.pathname) || [];
      if (req.method === "PUT") { objects.set(url.pathname, [...versions, { id: `v${next++}`, data: Buffer.concat(chunks) }]); return res.end(); }
      if (req.method === "DELETE") {
        const id = url.searchParams.get("versionId"), left = id ? versions.filter(item => item.id !== id) : [...versions, { id: `v${next++}`, hidden: true }];
        if (left.length) objects.set(url.pathname, left); else objects.delete(url.pathname);
        res.statusCode = 204; return res.end();
      }
      const current = versions.at(-1);
      if (!current || current.hidden) { res.statusCode = 404; return res.end(); }
      res.setHeader("x-amz-version-id", current.id);
      return res.end(req.method === "HEAD" ? undefined : current.data);
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const before = { ...process.env };
  // The panel shows the endpoint with the bucket at the end; both forms work.
  Object.assign(process.env, { EXAM_S3_ENDPOINT: `http://127.0.0.1:${server.address().port}/medscan-exames`, EXAM_S3_BUCKET: "medscan-exames", EXAM_S3_KEY_ID: "id", EXAM_S3_KEY: "segredo" });
  try {
    assert.equal(storage.mode(), "s3");
    await storage.put("exames/u/1.pdf", pdf.buffer, "application/pdf");
    assert.deepEqual([...objects.keys()], ["/medscan-exames/exames/u/1.pdf"]);
    assert.equal(seen[0].length, String(pdf.buffer.length)); assert.equal(seen[0].type, "application/pdf");
    assert.match(seen[0].auth, /^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request/);
    assert.deepEqual(await storage.get("exames/u/1.pdf"), pdf.buffer);
    await storage.put("exames/u/1.pdf", pdf.buffer, "application/pdf");
    await storage.remove("exames/u/1.pdf");
    assert.equal(objects.size, 0, "nenhuma versão pode sobrar depois de apagar");
    await storage.remove("exames/u/1.pdf");
    assert.equal(await storage.get("exames/u/1.pdf"), null);
    await assert.rejects(storage.put("exames/u/quebrado.pdf", pdf.buffer, "application/pdf"), { status: 503 });
  } finally {
    for (const name of ["EXAM_S3_ENDPOINT", "EXAM_S3_BUCKET", "EXAM_S3_KEY_ID", "EXAM_S3_KEY"]) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
    server.closeAllConnections(); server.close();
  }
});

test("Backblaze gets its own region in the signature, with the endpoint as the panel shows it", async t => {
  const names = { EXAM_S3_ENDPOINT: "s3.us-east-005.backblazeb2.com", EXAM_S3_BUCKET: "medscan-exames", EXAM_S3_KEY_ID: "id", EXAM_S3_KEY: "segredo" };
  const before = { ...process.env };
  let sent;
  t.mock.method(globalThis, "fetch", async request => { sent = request; return new Response("ok"); });
  Object.assign(process.env, names);
  try {
    await storage.get("exames/u/1.pdf");
    assert.equal(sent.url, "https://s3.us-east-005.backblazeb2.com/medscan-exames/exames/u/1.pdf");
    assert.match(sent.headers.get("authorization"), /\/us-east-005\/s3\/aws4_request/);
  } finally {
    for (const name of Object.keys(names)) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
  }
});

test("without settings the storage is off", async () => {
  assert.equal(storage.enabled(), false);
  await assert.rejects(storage.put("a", Buffer.alloc(1), "image/png"), { status: 503 });
});
