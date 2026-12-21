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
  const objects = new Map(), seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk)).on("end", () => {
      seen.push({ method: req.method, auth: req.headers.authorization || "", length: req.headers["content-length"], type: req.headers["content-type"] });
      if (req.url.includes("quebrado")) { res.statusCode = 403; return res.end("<Error/>"); }
      if (req.method === "PUT") { objects.set(req.url, Buffer.concat(chunks)); return res.end(); }
      if (req.method === "DELETE") { objects.delete(req.url); res.statusCode = 204; return res.end(); }
      if (!objects.has(req.url)) { res.statusCode = 404; return res.end("<Error/>"); }
      return res.end(objects.get(req.url));
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const before = { ...process.env };
  // The panel shows the endpoint with the bucket at the end; both forms work.
  Object.assign(process.env, { R2_ENDPOINT: `http://127.0.0.1:${server.address().port}/medscan-exames`, R2_BUCKET: "medscan-exames", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "segredo" });
  try {
    assert.equal(storage.mode(), "s3");
    await storage.put("exames/u/1.pdf", pdf.buffer, "application/pdf");
    assert.deepEqual([...objects.keys()], ["/medscan-exames/exames/u/1.pdf"]);
    assert.equal(seen[0].length, String(pdf.buffer.length)); assert.equal(seen[0].type, "application/pdf");
    assert.match(seen[0].auth, /^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request/);
    assert.deepEqual(await storage.get("exames/u/1.pdf"), pdf.buffer);
    await storage.remove("exames/u/1.pdf");
    assert.equal(await storage.get("exames/u/1.pdf"), null);
    await assert.rejects(storage.put("exames/u/quebrado.pdf", pdf.buffer, "application/pdf"), { status: 503 });
  } finally {
    for (const name of ["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
    server.closeAllConnections(); server.close();
  }
});

test("without settings the storage is off", async () => {
  assert.equal(storage.enabled(), false);
  await assert.rejects(storage.put("a", Buffer.alloc(1), "image/png"), { status: 503 });
});
