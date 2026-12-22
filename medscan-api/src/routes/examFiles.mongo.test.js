// "Meus exames" against a real MongoDB and the real Express app. Same rules as
// endToEnd.mongo.test.js: skipped unless MONGO_TEST_URI is a throwaway database.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const mongoose = require("mongoose");

const uri = process.env.MONGO_TEST_URI && process.env.MONGO_TEST_URI.replace(/\/([^/?]+)(\?|$)/, "/$1_exams$2");
const skip = !uri && "defina MONGO_TEST_URI para rodar contra um MongoDB de teste";
const dir = path.join(os.tmpdir(), `medscan-exames-${process.pid}`);
const PDF = Buffer.from("%PDF-1.7 laudo"), JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9]);
let server, base;

before(async () => {
  if (skip) return;
  assert.ok(!/mongodb\.net/.test(uri), "use a throwaway database, never Atlas");
  Object.assign(process.env, { JWT_SECRET: process.env.JWT_SECRET || "e2e-test-secret", EXAM_STORAGE: "local", EXAM_STORAGE_DIR: dir, EXAM_QUOTA_MB: "1" });
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  const { app } = require("../../server");
  await new Promise(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (skip) return;
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
});

const stored = () => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter(name => /\.\w+$/.test(name)) : [];
async function call(method, url, { token, body, headers } = {}) {
  const form = body instanceof FormData;
  const response = await fetch(base + url, { method, headers: { ...(body && !form ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: form ? body : body ? JSON.stringify(body) : undefined });
  const bytes = Buffer.from(await response.arrayBuffer());
  let json = null; try { json = JSON.parse(bytes.toString()); } catch { /* a file */ }
  return { status: response.status, headers: response.headers, bytes, body: json };
}
async function signUp(email) {
  const res = await call("POST", "/api/auth/register", { body: { name: "Ana Souza", email, birthDate: "1990-05-10", password: "Senha12345" } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token;
}
function exam(fields = {}, files = [PDF], thumb = JPG) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ name: "Colesterol", type: "blood", date: "2026-10-22", lab: "Lab", consent: "true", ...fields })) form.append(key, value);
  files.forEach((file, index) => form.append("files", new Blob([file], { type: "application/octet-stream" }), `x${index}`));
  if (thumb) form.append("thumb", new Blob([thumb]), "t.jpg");
  return form;
}

test("exam files: consent, private access, edit, linked results, quota and removal", { skip }, async () => {
  const token = await signUp("ana.exames@example.test"), stranger = await signUp("outra.exames@example.test");
  assert.equal((await call("GET", "/api/exam-files")).status, 401);
  assert.equal((await call("POST", "/api/exam-files", { token, body: exam({ consent: "" }) })).status, 403);
  assert.equal(stored().length, 0, "nothing is kept before the person agrees");

  const created = await call("POST", "/api/exam-files", { token, body: exam({ pageCount: "2" }) });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body._id;
  assert.equal(created.body.pageCount, 2);
  assert.ok(!JSON.stringify(created.body).includes("exames/"));
  assert.equal((await call("POST", "/api/exam-files", { token, body: exam({ consent: "", name: "Raio-X", type: "image" }, [JPG, JPG]) })).status, 201, "agreement is asked once");
  assert.equal((await call("POST", "/api/exam-files", { token, body: exam({}, [Buffer.from("<html>")]) })).status, 400);
  assert.equal((await call("POST", "/api/exam-files", { token, body: exam({ monitoredPersonId: "desconhecido" }) })).status, 404);

  const file = await call("GET", `/api/exam-files/${id}/content/0`, { token });
  assert.equal(file.status, 200); assert.deepEqual(file.bytes, PDF);
  assert.match(file.headers.get("content-disposition"), /attachment; filename="2026-10-22-colesterol\.pdf"/);
  assert.equal(file.headers.get("cache-control"), "private, no-store");
  assert.deepEqual((await call("GET", `/api/exam-files/${id}/content/thumb`, { token })).bytes, JPG);
  for (const part of ["1", "-1", "constructor", "0.5"]) assert.equal((await call("GET", `/api/exam-files/${id}/content/${part}`, { token })).status, 404);

  // Another account can neither see, open, change, delete nor link it.
  assert.equal((await call("GET", "/api/exam-files", { token: stranger })).body.files.length, 0);
  assert.equal((await call("GET", `/api/exam-files/${id}/content/0`, { token: stranger })).status, 404);
  assert.equal((await call("PATCH", `/api/exam-files/${id}`, { token: stranger, body: { name: "X" } })).status, 404);
  assert.equal((await call("DELETE", `/api/exam-files/${id}`, { token: stranger })).status, 404);
  const lab = { name: "LDL", value: 128, unit: "mg/dL", date: "2026-10-22", examFileId: id };
  assert.equal((await call("POST", "/api/health/labs", { token: stranger, body: lab })).status, 404);

  assert.equal((await call("POST", "/api/health/labs", { token, body: lab })).status, 201);
  const edited = await call("PATCH", `/api/exam-files/${id}`, { token, body: { name: "Colesterol e frações", userId: "x", pages: [] } });
  assert.equal(edited.body.name, "Colesterol e frações"); assert.equal(edited.body.date, "2026-10-22");
  const listed = await call("GET", "/api/exam-files", { token });
  assert.equal(listed.body.files.find(item => item._id === id).results[0].value, 128);
  assert.equal(listed.body.consent, true);

  const big = await call("POST", "/api/exam-files", { token, body: exam({}, [Buffer.concat([PDF, Buffer.alloc(1100000)])]) });
  assert.equal(big.status, 413);

  const zip = await call("GET", "/api/exam-files/export", { token });
  assert.equal(zip.status, 200); assert.equal(zip.bytes.subarray(0, 2).toString(), "PK"); assert.ok(zip.bytes.includes("meus/2026-10-22-raio-x-pagina-2.jpg"));

  assert.equal((await call("DELETE", `/api/exam-files/${id}`, { token })).status, 204);
  assert.equal(stored().length, 3, "only the other exam is left");
  assert.equal((await call("GET", "/api/health/labs", { token })).body.records[0].examFileId, null, "typed values stay");

  const exported = await call("GET", "/api/privacy/export", { token });
  assert.equal(exported.body.examFiles.length, 1); assert.ok(!exported.bytes.includes("exames/"));
  assert.equal((await call("DELETE", "/api/privacy/data/examFiles", { token, body: { confirm: true } })).body.deleted, 1);
  assert.equal(stored().length, 0);
});

test("removing a relative or the account erases the stored files", { skip }, async () => {
  const token = await signUp("ana.apaga@example.test");
  const relative = (await call("POST", "/api/profile/relatives", { token, body: { name: "José", relation: "Pai", consent: true } })).body;
  assert.ok(relative.id, JSON.stringify(relative));
  await call("POST", "/api/exam-files", { token, body: exam({ monitoredPersonId: relative.id }) });
  await call("POST", "/api/exam-files", { token, body: exam() });
  assert.equal(stored().length, 4);
  assert.equal((await call("DELETE", `/api/profile/relatives/${relative.id}`, { token, body: { confirm: true } })).status, 200);
  assert.equal(stored().length, 2);
  assert.equal((await call("POST", "/api/privacy/delete-account", { token, body: { password: "Senha12345", confirmation: "EXCLUIR" } })).status, 204);
  assert.equal(stored().length, 0);
});

test("doctor link shows only the chosen exams, after identification and until revoked", { skip }, async () => {
  const token = await signUp("ana.medico@example.test");
  const first = (await call("POST", "/api/exam-files", { token, body: exam() })).body, second = (await call("POST", "/api/exam-files", { token, body: exam({ name: "Outro" }) })).body;
  assert.equal((await call("POST", "/api/shares", { token, body: { sections: ["files"], examFileIds: ["507f1f77bcf86cd799439011"] } })).status, 404);
  const plain = (await call("POST", "/api/shares", { token, body: {} })).body;
  assert.ok(!plain.sections.includes("files"), "files are opt-in");
  const link = (await call("POST", "/api/shares", { token, body: { sections: ["files"], examFileIds: [first._id] } })).body;
  const url = id => `/api/public/share/${link.token}/files/${id}/0`;
  assert.equal((await call("GET", url(first._id))).status, 403);
  const opened = (await call("POST", `/api/public/share/${link.token}/open`, { body: { viewerName: "Dra. Paula Lima" } })).body;
  assert.deepEqual(opened.files.map(item => item._id), [first._id]);
  const headers = { "x-view-key": opened.viewKey };
  assert.deepEqual((await call("GET", url(first._id), { headers })).bytes, PDF);
  assert.equal((await call("GET", url(second._id), { headers })).status, 404);
  assert.equal((await call("GET", `/api/public/share/${plain.token}/files/${first._id}/0`, { headers })).status, 404);
  await call("POST", `/api/shares/${link._id}/revoke`, { token });
  assert.equal((await call("GET", url(first._id), { headers })).status, 404);
});
