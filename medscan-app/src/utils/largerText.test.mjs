import { test } from "node:test";
import assert from "node:assert/strict";
import { largerText } from "./largerText.js";

test("small texts grow with their line height; titles and boxes stay", () => {
  const out = largerText({ small: { fontSize: 9 }, body: { fontSize: 14, lineHeight: 20, color: "red" }, title: { fontSize: 30, lineHeight: 34 }, box: { padding: 4 } });
  assert.deepEqual(out, { small: { fontSize: 13 }, body: { fontSize: 16, lineHeight: 23, color: "red" }, title: { fontSize: 30, lineHeight: 34 }, box: { padding: 4 } });
});
