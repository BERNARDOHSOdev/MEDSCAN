import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EMERGENCY_RULES, detectEmergency } from "./emergencyRules.js";

const api = createRequire(import.meta.url)("../../../medscan-api/src/services/emergencyRules.js");

test("as regras de emergência do app são as mesmas da API", () => {
  assert.deepEqual(EMERGENCY_RULES, api.EMERGENCY_RULES);
  for (const text of ["Dor no peito", "não estou com dor no peito", "não melhora, falta de ar", "sem ar condicionado", "tosse", "não quero mais viver"]) {
    assert.deepEqual(detectEmergency(text), api.detectEmergency(text), text);
  }
});
