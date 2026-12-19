import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikeResetToken, newPasswordProblem } from "./passwordReset.js";

test("new password follows the sign-up rules and must be typed twice", () => {
  assert.match(newPasswordProblem("", ""), /Digite/);
  assert.match(newPasswordProblem("Ab1", "Ab1"), /8 caracteres/);
  assert.match(newPasswordProblem("abcdefgh1", "abcdefgh1"), /maiúscula/);
  assert.match(newPasswordProblem("NovaSenha1", "NovaSenha2"), /não são iguais/);
  assert.equal(newPasswordProblem("NovaSenha1", "NovaSenha1"), "");
});

test("reset link token shape", () => {
  assert.equal(looksLikeResetToken("a".repeat(43)), true);
  assert.equal(looksLikeResetToken("curto"), false);
  assert.equal(looksLikeResetToken(undefined), false);
});
