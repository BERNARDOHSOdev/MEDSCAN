// Pure image work behind "Escanear papel": find the sheet in a photo,
// straighten it and even out the light. Everything runs on the device, over
// { width, height, data } in RGBA, so it can also be tested in Node.
// Corners are always [top left, top right, bottom right, bottom left], 0 to 1.
export const FULL_PAGE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
export const SCAN_MODES = [{ id: "document", label: "Documento" }, { id: "gray", label: "Preto e branco" }, { id: "original", label: "Original" }];
const A4 = Math.SQRT2;

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const areaOf = points => Math.abs(points.reduce((sum, point, index) => { const next = points[(index + 1) % points.length]; return sum + point.x * next.y - next.x * point.y; }, 0)) / 2;

// Four corners in order, turning always to the same side, and not a sliver.
export function validCorners(corners) {
  return corners.every((point, index) => cross(point, corners[(index + 1) % 4], corners[(index + 2) % 4]) > 0.004) && areaOf(corners) > 0.02;
}

// Paper is light and has little color, so the darkest channel separates it
// from wood, skin and fabric. A 3x3 mean removes noise.
function paperness({ width, height, data }) {
  const raw = new Uint8Array(width * height), out = new Uint8Array(width * height);
  for (let i = 0; i < raw.length; i += 1) raw[i] = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    let sum = 0, count = 0;
    for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v += 1) for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u += 1) { sum += raw[v * width + u]; count += 1; }
    out[y * width + x] = sum / count;
  }
  return out;
}

// How smooth each point is: the border of the sheet cuts the smooth areas even
// when a shadow makes one side of the paper darker than the table.
function smoothness(map, width, height) {
  const out = new Uint8Array(map.length);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const at = y * width + x;
    const across = Math.abs(map[y * width + Math.min(width - 1, x + 1)] - map[y * width + Math.max(0, x - 1)]);
    const down = Math.abs(map[Math.min(height - 1, y + 1) * width + x] - map[Math.max(0, y - 1) * width + x]);
    out[at] = 255 - Math.max(across, down);
  }
  return out;
}

// Connected areas above the threshold, as size and the ends of each row.
function areasOf(map, width, height, threshold, minSize) {
  const seen = new Uint8Array(map.length), stack = new Int32Array(map.length);
  const areas = [];
  for (let start = 0; start < map.length; start += 1) {
    if (seen[start] || map[start] < threshold) continue;
    let top = 0, size = 0;
    const left = new Int32Array(height).fill(-1), right = new Int32Array(height);
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const at = stack[--top], x = at % width, y = (at - x) / width;
      size += 1;
      if (left[y] < 0 || x < left[y]) left[y] = x;
      if (x > right[y]) right[y] = x;
      if (x > 0 && !seen[at - 1] && map[at - 1] >= threshold) { seen[at - 1] = 1; stack[top++] = at - 1; }
      if (x < width - 1 && !seen[at + 1] && map[at + 1] >= threshold) { seen[at + 1] = 1; stack[top++] = at + 1; }
      if (y > 0 && !seen[at - width] && map[at - width] >= threshold) { seen[at - width] = 1; stack[top++] = at - width; }
      if (y < height - 1 && !seen[at + width] && map[at + width] >= threshold) { seen[at + width] = 1; stack[top++] = at + width; }
    }
    if (size >= minSize) areas.push({ size, left, right });
  }
  return areas;
}

function hullOf({ left, right }) {
  const points = [];
  left.forEach((x, y) => { if (x >= 0) { points.push({ x, y }); if (right[y] !== x) points.push({ x: right[y], y }); } });
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = list => {
    const chain = [];
    for (const point of list) { while (chain.length > 1 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop(); chain.push(point); }
    chain.pop();
    return chain;
  };
  return [...half(points), ...half([...points].reverse())];
}

// Largest four-sided shape with its corners on the outline.
function largestQuad(outline) {
  const step = Math.max(1, outline.length / 60);
  const points = Array.from({ length: Math.min(60, outline.length) }, (_, index) => outline[Math.floor(index * step)]);
  let best = null, bestArea = 0;
  for (let i = 0; i < points.length; i += 1) for (let k = i + 2; k < points.length; k += 1) {
    let one = null, two = null, oneArea = 0, twoArea = 0;
    for (let j = 0; j < points.length; j += 1) {
      if (j === i || j === k) continue;
      const size = Math.abs(cross(points[i], points[k], points[j]));
      if (j > i && j < k) { if (size > oneArea) { oneArea = size; one = points[j]; } }
      else if (size > twoArea) { twoArea = size; two = points[j]; }
    }
    if (one && two && oneArea + twoArea > bestArea) { bestArea = oneArea + twoArea; best = [points[i], one, points[k], two]; }
  }
  return best;
}

// Clockwise on the screen, starting from the corner nearest to the top left.
function ordered(points) {
  const center = { x: points.reduce((sum, p) => sum + p.x, 0) / 4, y: points.reduce((sum, p) => sum + p.y, 0) / 4 };
  const around = [...points].sort((a, b) => Math.atan2(a.y - center.y, a.x - center.x) - Math.atan2(b.y - center.y, b.x - center.x));
  const first = around.reduce((best, point, index) => point.x + point.y < around[best].x + around[best].y ? index : best, 0);
  return around.map((_, index) => around[(first + index) % 4]);
}

const sample = (map, width, height, x, y) => map[Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))];

// Moves one side to where the light changes most and says how clear it is.
// A side on the border of the photo has nothing outside to compare with.
function fitSide(map, width, height, a, b) {
  const length = distance(a, b), along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }, out = { x: along.y, y: -along.x };
  const nearBorder = point => point.x < 4 || point.y < 4 || point.x > width - 5 || point.y > height - 5;
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (nearBorder(a) && nearBorder(b) && nearBorder(middle)) return { a, b, border: true };
  const found = []; let total = 0, count = 0;
  for (let part = 0.08; part <= 0.92; part += 0.02) {
    const base = { x: a.x + along.x * length * part, y: a.y + along.y * length * part };
    let best = -Infinity, bestAt = 0;
    for (let shift = -5; shift <= 5; shift += 1) {
      const change = sample(map, width, height, base.x + out.x * (shift - 1.5), base.y + out.y * (shift - 1.5)) - sample(map, width, height, base.x + out.x * (shift + 1.5), base.y + out.y * (shift + 1.5));
      if (change > best) { best = change; bestAt = shift; }
    }
    total += Math.max(0, best); count += 1;
    if (best > 8) found.push({ t: length * part, shift: bestAt });
  }
  const contrast = total / count;
  if (found.length < 12) return { a, b, contrast };
  // Straight line through the points, ignoring the ones far from the median.
  const median = [...found].map(point => point.shift).sort((p, q) => p - q)[found.length >> 1];
  const kept = found.filter(point => Math.abs(point.shift - median) <= 2.5);
  const meanT = kept.reduce((sum, p) => sum + p.t, 0) / kept.length, meanShift = kept.reduce((sum, p) => sum + p.shift, 0) / kept.length;
  const spread = kept.reduce((sum, p) => sum + (p.t - meanT) ** 2, 0);
  const slope = spread ? kept.reduce((sum, p) => sum + (p.t - meanT) * (p.shift - meanShift), 0) / spread : 0;
  const move = (point, t) => { const shift = meanShift + slope * (t - meanT); return { x: point.x + out.x * shift, y: point.y + out.y * shift }; };
  return { a: move(a, 0), b: move(b, length), contrast };
}

function meet(first, second) {
  const d1 = { x: first.b.x - first.a.x, y: first.b.y - first.a.y }, d2 = { x: second.b.x - second.a.x, y: second.b.y - second.a.y };
  const base = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(base) < 1e-6) return first.b;
  const t = ((second.a.x - first.a.x) * d2.y - (second.a.y - first.a.y) * d2.x) / base;
  return { x: first.a.x + d1.x * t, y: first.a.y + d1.y * t };
}

// image: the photo reduced to about 400 px. Returns the corners, or null when
// no sheet stands out (the person then marks them by hand).
export function findPage(image) {
  const { width, height } = image, map = paperness(image), total = width * height;
  let best = null;
  const tryAreas = (source, threshold, minFilled) => { for (const light of areasOf(source, width, height, threshold, total * 0.12)) {
    const outline = hullOf(light), outlineArea = areaOf(outline);
    if (outline.length < 4 || light.size > total * 0.985) continue;
    const quad = largestQuad(outline);
    if (!quad) continue;
    const corners = ordered(quad), shape = areaOf(corners) / outlineArea, filled = Math.min(1, light.size / outlineArea);
    if (shape < 0.88 || filled < minFilled) continue;
    const sides = corners.map((corner, index) => fitSide(map, width, height, corner, corners[(index + 1) % 4]));
    const free = sides.filter(side => !side.border);
    if (free.length < 2 || free.some(side => side.contrast < 12)) continue;
    const clear = free.reduce((sum, side) => sum + Math.min(1, side.contrast / 60), 0) / free.length;
    const score = shape * shape * Math.sqrt(filled) * (0.5 + clear / 2) - (4 - free.length) * 0.08;
    if (best && score <= best.score) continue;
    const refined = corners.map((_, index) => meet(sides[(index + 3) % 4], sides[index]))
      .map(point => ({ x: Math.min(1, Math.max(0, (point.x + 0.5) / width)), y: Math.min(1, Math.max(0, (point.y + 0.5) / height)) }));
    if (validCorners(refined)) best = { score, corners: refined };
  } };
  for (let threshold = 60; threshold <= 236; threshold += 11) tryAreas(map, threshold, 0.6);
  const smooth = smoothness(map, width, height);
  for (const step of [4, 7, 11, 16, 24]) tryAreas(smooth, 255 - step, 0.4);
  return best && best.score > 0.6 ? best.corners : null;
}

// Quarter turns to the right, by choosing which corner becomes the top left.
export const turned = (corners, turns) => corners.map((_, index) => corners[(index - turns + 8) % 4]);

// Height over width of the real sheet, undoing the angle of the camera. Needs
// both pairs of sides to converge; otherwise the measured sides are used.
function trueRatio(points, width, height) {
  const [m1, m2, m4, m3] = points.map(point => [point.x - width / 2, point.y - height / 2, 1]);
  const times = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(times(m1, m4), m3) / dot(times(m2, m4), m3), k3 = dot(times(m1, m4), m2) / dot(times(m3, m4), m2);
  const across = m2.map((value, i) => k2 * value - m1[i]), down = m3.map((value, i) => k3 * value - m1[i]);
  const focal2 = -(across[0] * down[0] + across[1] * down[1]) / (across[2] * down[2]), side = Math.max(width, height);
  if (!(focal2 > (side * 0.4) ** 2 && focal2 < (side * 4) ** 2)) return null;
  const length = v => Math.sqrt((v[0] ** 2 + v[1] ** 2) / focal2 + v[2] ** 2);
  return length(down) / length(across);
}

// Size of the straightened page. Close to A4 becomes A4.
export function pageSize(corners, width, height, maxSide = 2200) {
  const points = corners.map(point => ({ x: point.x * width, y: point.y * height }));
  let w = Math.max(distance(points[0], points[1]), distance(points[3], points[2])), h = Math.max(distance(points[1], points[2]), distance(points[0], points[3]));
  const seen = trueRatio(points, width, height);
  // Only trusted near what was measured: a wrong corner can make it wild.
  if (seen && seen / (h / w) > 0.6 && seen / (h / w) < 1.7) { if (seen > h / w) h = w * seen; else w = h / seen; }
  const ratio = Math.max(w, h) / Math.min(w, h);
  if (Math.abs(ratio / A4 - 1) < 0.1) { if (h >= w) h = w * A4; else w = h * A4; }
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

// Perspective correction: each output pixel is looked up in the photo.
export function straighten(image, corners, size) {
  const { width: sw, height: sh, data } = image, { width, height } = size;
  const [p0, p1, p2, p3] = corners.map(point => ({ x: point.x * sw, y: point.y * sh }));
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y, base = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / base, h = (dx1 * sy - sx * dy1) / base;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, at = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1, at += 4) {
      const u = (x + 0.5) / width, w = g * u + h * v + 1;
      const px = Math.min(sw - 1.001, Math.max(0, (a * u + b * v + p0.x) / w - 0.5)), py = Math.min(sh - 1.001, Math.max(0, (d * u + e * v + p0.y) / w - 0.5));
      const x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, i = (y0 * sw + x0) * 4, below = i + sw * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      out[at] = data[i] * w00 + data[i + 4] * w10 + data[below] * w01 + data[below + 4] * w11;
      out[at + 1] = data[i + 1] * w00 + data[i + 5] * w10 + data[below + 1] * w01 + data[below + 5] * w11;
      out[at + 2] = data[i + 2] * w00 + data[i + 6] * w10 + data[below + 2] * w01 + data[below + 6] * w11;
      out[at + 3] = 255;
    }
  }
  return { width, height, data: out };
}

// The color of the empty paper in each block of the page, per channel. Blocks
// covered by a picture borrow from their neighbors, down to a limit, so a dark
// image stays dark instead of being washed out.
function paperLight({ width, height, data }) {
  const block = Math.max(16, Math.round(Math.max(width, height) / 48)), cols = Math.ceil(width / block), rows = Math.ceil(height / block);
  let grid = new Float32Array(cols * rows * 3);
  const counts = new Uint32Array(256);
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) for (let channel = 0; channel < 3; channel += 1) {
    counts.fill(0); let total = 0;
    for (let y = row * block; y < Math.min(height, (row + 1) * block); y += 2) for (let x = col * block; x < Math.min(width, (col + 1) * block); x += 2) { counts[data[(y * width + x) * 4 + channel]] += 1; total += 1; }
    let level = 255, left = total * 0.2;
    while (level > 0 && (left -= counts[level]) > 0) level -= 1;
    grid[(row * cols + col) * 3 + channel] = level;
  }
  const around = combine => {
    const next = new Float32Array(grid.length);
    for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) for (let channel = 0; channel < 3; channel += 1) {
      const values = [];
      for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r += 1) for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c += 1) values.push(grid[(r * cols + c) * 3 + channel]);
      next[(row * cols + col) * 3 + channel] = combine(values);
    }
    grid = next;
  };
  around(values => Math.max(...values));
  for (let channel = 0; channel < 3; channel += 1) {
    const levels = []; for (let i = channel; i < grid.length; i += 3) levels.push(grid[i]);
    const floor = levels.sort((p, q) => p - q)[Math.floor(levels.length * 0.75)] * 0.35;
    for (let i = channel; i < grid.length; i += 3) grid[i] = Math.max(1, floor, grid[i]);
  }
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  around(mean); around(mean);
  return { grid, cols, rows, block };
}

// Takes shadows away and makes the paper white without erasing faint print:
// everything is only scaled by the light around it, never cut to black/white.
export function enhance(image, mode) {
  if (mode === "original") return image;
  const { width, height, data } = image, { grid, cols, rows, block } = paperLight(image);
  const gray = mode === "gray", low = gray ? 0.12 : 0.06, high = 0.94, curve = new Uint8Array(1025);
  for (let i = 0; i <= 1024; i += 1) { const value = Math.min(1, Math.max(0, (i / 1024 * 1.1 - low) / (high - low))); curve[i] = Math.round(255 * value ** (gray ? 1.25 : 1.1)); }
  const row = new Float32Array(cols * 3);
  for (let y = 0, at = 0; y < height; y += 1) {
    const gy = Math.min(rows - 1, Math.max(0, (y + 0.5) / block - 0.5)), y0 = gy | 0, y1 = Math.min(rows - 1, y0 + 1), fy = gy - y0;
    for (let i = 0; i < row.length; i += 1) row[i] = grid[y0 * cols * 3 + i] * (1 - fy) + grid[y1 * cols * 3 + i] * fy;
    for (let x = 0; x < width; x += 1, at += 4) {
      const gx = Math.min(cols - 1, Math.max(0, (x + 0.5) / block - 0.5)), x0 = gx | 0, x1 = Math.min(cols - 1, x0 + 1), fx = gx - x0;
      const r = data[at] / (row[x0 * 3] * (1 - fx) + row[x1 * 3] * fx), g = data[at + 1] / (row[x0 * 3 + 1] * (1 - fx) + row[x1 * 3 + 1] * fx), b = data[at + 2] / (row[x0 * 3 + 2] * (1 - fx) + row[x1 * 3 + 2] * fx);
      if (gray) data[at] = data[at + 1] = data[at + 2] = curve[Math.min(1024, (r * 0.3 + g * 0.59 + b * 0.11) / 1.1 * 1024 | 0)];
      else { data[at] = curve[Math.min(1024, r / 1.1 * 1024 | 0)]; data[at + 1] = curve[Math.min(1024, g / 1.1 * 1024 | 0)]; data[at + 2] = curve[Math.min(1024, b / 1.1 * 1024 | 0)]; }
    }
  }
  return image;
}
