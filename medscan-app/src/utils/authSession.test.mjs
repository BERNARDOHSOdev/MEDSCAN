import { test } from "node:test";
import assert from "node:assert/strict";

function memoryStorage() {
  const data = new Map();
  return { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k), data };
}
globalThis.localStorage = memoryStorage();
globalThis.sessionStorage = memoryStorage();
const { saveSession, readSavedSession, clearSavedSession, AUTH_KEY } = await import("./authSession.js");
const user = { id: "u1", name: "Ana", email: "ana@example.test", age: 30, extra: "not saved" };

test("remembered session survives in localStorage and keeps only account basics", () => {
  assert.equal(saveSession("tok", user, true), true);
  const saved = readSavedSession();
  assert.equal(saved.token, "tok"); assert.equal(saved.remember, true); assert.equal(saved.user.extra, undefined);
  assert.equal(sessionStorage.getItem(AUTH_KEY), null);
});

test("not remembered goes to sessionStorage and replaces the remembered one", () => {
  saveSession("tok2", user, false);
  assert.equal(localStorage.getItem(AUTH_KEY), null);
  assert.deepEqual([readSavedSession().token, readSavedSession().remember], ["tok2", false]);
});

test("clear and corrupted values leave no session", () => {
  clearSavedSession();
  assert.equal(readSavedSession(), null);
  localStorage.setItem(AUTH_KEY, "{broken");
  assert.equal(readSavedSession(), null);
  assert.equal(localStorage.getItem(AUTH_KEY), null);
});
