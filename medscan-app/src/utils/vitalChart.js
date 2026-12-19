// Points for the big chart on Monitorar. Values go oldest to newest; every
// series in `series` shares the same scale so pressure lines stay comparable.
export function chartScale(series, padding = 0.12) {
  const all = series.flat().filter(Number.isFinite);
  if (!all.length) return null;
  let min = Math.min(...all), max = Math.max(...all);
  if (min === max) { min -= 1; max += 1; }
  const room = (max - min) * padding;
  return { min: min - room, max: max + room };
}

export function chartPoints(values, width, height, scale, top = 6, bottom = 6) {
  if (!scale || values.length < 2 || width <= 0) return [];
  const usable = height - top - bottom;
  return values.map((value, index) => ({
    x: Math.round((index / (values.length - 1)) * width * 10) / 10,
    y: Math.round((top + (1 - (value - scale.min) / (scale.max - scale.min)) * usable) * 10) / 10
  }));
}

// Closed path under a line, for the soft gradient area.
export function areaPath(points, height) {
  if (points.length < 2) return "";
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
  return `${line} L${points[points.length - 1].x} ${height} L${points[0].x} ${height} Z`;
}

// "↓ 4 mmHg desde a última" style change between the two newest values.
export function changeLabel(history, key, unit) {
  if (history.length < 2) return "";
  const diff = history[0].value[key] - history[1].value[key];
  if (!Number.isFinite(diff)) return "";
  if (Math.abs(diff) < 0.05) return "igual à última";
  const amount = String(Math.round(Math.abs(diff) * 10) / 10).replace(".", ",");
  return `${diff > 0 ? "↑" : "↓"} ${amount} ${unit} desde a última`;
}
