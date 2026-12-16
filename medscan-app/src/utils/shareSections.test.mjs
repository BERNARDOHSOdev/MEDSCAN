import { test } from "node:test";
import assert from "node:assert/strict";
import { deviceLabel, expiresLabel } from "./shareSections.js";

test("expiry labels count down in minutes, hours and days", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(expiresLabel("2026-12-16T12:30:00Z", now), "expira em 30 min");
  assert.equal(expiresLabel("2026-12-17T12:00:00Z", now), "expira em 24 h");
  assert.equal(expiresLabel("2026-12-23T12:00:00Z", now), "expira em 7 dias");
  assert.equal(expiresLabel("2026-12-16T11:00:00Z", now), "expirou");
});

test("device label is short and readable", () => {
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1"), "Safari no iPhone/iPad");
  assert.equal(deviceLabel("Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537"), "Chrome no Windows");
  assert.equal(deviceLabel(""), "Navegador não identificado");
});
