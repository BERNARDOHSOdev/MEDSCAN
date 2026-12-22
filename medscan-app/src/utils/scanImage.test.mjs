import { test } from "node:test";
import assert from "node:assert/strict";
import { enhance, findPage, FULL_PAGE, pageSize, straighten, turned, validCorners } from "./scanImage.js";
import { jpegsToPdf } from "./imagePdf.js";

// A sheet with lines of text over a table, lit from one side.
function photo(corners, { width = 300, height = 400, table = [120, 84, 58], paper = [236, 234, 228], shade = 0.35 } = {}) {
  const data = new Uint8ClampedArray(width * height * 4), points = corners.map(p => ({ x: p.x * width, y: p.y * height }));
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const inside = points.every((p, i) => { const q = points[(i + 1) % 4]; return (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) >= 0; });
    const text = inside && y % 9 < 2 && x % 7 < 4 && x > width * 0.35 && x < width * 0.65;
    const light = 1 - shade * x / width, noise = ((x * 7919 + y * 104729) % 13) - 6;
    const color = text ? [40, 40, 44] : inside ? paper : table;
    for (let c = 0; c < 3; c += 1) data[(y * width + x) * 4 + c] = color[c] * light + noise;
    data[(y * width + x) * 4 + 3] = 255;
  }
  return { width, height, data };
}
const sheet = [{ x: 0.2, y: 0.12 }, { x: 0.83, y: 0.17 }, { x: 0.9, y: 0.88 }, { x: 0.1, y: 0.84 }];
const near = (found, expected, limit) => found.forEach((p, i) => assert.ok(Math.hypot(p.x - expected[i].x, p.y - expected[i].y) < limit, `corner ${i}: ${JSON.stringify(p)}`));

test("finds the sheet on a wooden, dark or gray table", () => {
  for (const table of [[120, 84, 58], [30, 32, 36], [150, 150, 152]]) {
    const found = findPage(photo(sheet, { table }));
    assert.ok(found, `table ${table}`);
    near(found, sheet, 0.015);
  }
});

test("finds the sheet when a shadow makes part of it darker than the table", () => {
  const found = findPage(photo(sheet, { table: [150, 150, 152], shade: 0.75 }));
  assert.ok(found); near(found, sheet, 0.015);
});

test("does not invent a sheet when nothing stands out", () => {
  assert.equal(findPage(photo(sheet, { table: [236, 234, 228] })), null);
  assert.equal(findPage(photo(FULL_PAGE)), null);
});

test("crossed or folded corners are refused", () => {
  assert.ok(validCorners(sheet)); assert.ok(validCorners(FULL_PAGE));
  assert.ok(!validCorners([sheet[1], sheet[0], sheet[2], sheet[3]]));
  assert.ok(!validCorners([sheet[0], sheet[1], { x: 0.3, y: 0.3 }, sheet[3]]));
});

test("straightens to A4 and turns to the right", () => {
  const image = { width: 2, height: 2, data: Uint8ClampedArray.from([10, 10, 10, 255, 20, 20, 20, 255, 40, 40, 40, 255, 30, 30, 30, 255]) };
  const red = turns => { const { data } = straighten(image, turned(FULL_PAGE, turns), { width: 2, height: 2 }); return [0, 4, 12, 8].map(i => Math.round(data[i] / 10)); };
  assert.deepEqual(red(0), [1, 2, 3, 4]);
  assert.deepEqual(red(1), [4, 1, 2, 3]);
  const size = pageSize(FULL_PAGE, 3000, 4000);
  assert.ok(Math.abs(size.height / size.width - Math.SQRT2) < 0.001); assert.equal(size.height, 2200);
  // A4 seen by a camera tilted 40 degrees, projected by hand.
  const tilt = 40 * Math.PI / 180, seen = [[-1, -Math.SQRT2], [1, -Math.SQRT2], [1, Math.SQRT2], [-1, Math.SQRT2]].map(([x, y]) => { const a = x * Math.cos(0.3) - y * Math.sin(0.3), b = x * Math.sin(0.3) + y * Math.cos(0.3), z = 5 - b * Math.sin(tilt); return { x: 0.5 + a / z, y: 0.5 + b * Math.cos(tilt) / z * 0.75 }; });
  const tilted = pageSize(seen, 3000, 4000);
  assert.ok(Math.abs(tilted.height / tilted.width - Math.SQRT2) < 0.001, `${tilted.height / tilted.width}`);
  assert.deepEqual(pageSize(FULL_PAGE, 1000, 3000), { width: 733, height: 2200 }, "a long receipt keeps its shape");
});

test("evens the light: white paper everywhere, print still dark", () => {
  const image = photo(FULL_PAGE, { shade: 0.5 }), original = image.data.slice();
  const at = (data, x, y) => data[(y * image.width + x) * 4 + 1];
  assert.equal(enhance(image, "original").data, image.data);
  assert.deepEqual(image.data, original);
  enhance(image, "document");
  for (const x of [20, 280]) assert.ok(at(image.data, x, 200) > 240, `paper at ${x}`);
  assert.ok(at(image.data, 141, 198) < 90, "print");
});

test("faint print stays visible", () => {
  const image = photo(FULL_PAGE, { shade: 0 });
  for (let x = 20; x < 60; x += 1) for (let c = 0; c < 3; c += 1) image.data[(200 * image.width + x) * 4 + c] = 200;
  enhance(image, "gray");
  assert.ok(image.data[(200 * image.width + 30) * 4] < 225);
});

test("PDF has one page per picture and a correct table of objects", () => {
  const bytes = Uint8Array.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]);
  const pdf = Buffer.from(jpegsToPdf([{ bytes, width: 1000, height: 1414 }, { bytes, width: 1414, height: 1000 }])).toString("latin1");
  assert.match(pdf, /^%PDF-1\.4/); assert.match(pdf, /\/Count 2 /); assert.equal(pdf.match(/\/DCTDecode/g).length, 2);
  const start = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(start, start + 4), "xref");
  const rows = pdf.slice(start).match(/\d{10} 00000 n/g).map(row => Number(row.slice(0, 10)));
  rows.forEach((offset, index) => assert.ok(pdf.slice(offset).startsWith(`${index + 1} 0 obj`)));
});
