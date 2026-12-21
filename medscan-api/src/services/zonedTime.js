// Times are stored as local "HH:MM" strings in Brasília time. The server runs
// in UTC, so every reminder is computed through this time zone explicitly.
const TIME_ZONE = process.env.APP_TIME_ZONE || "America/Sao_Paulo";

function parts(date, timeZone = TIME_ZONE) {
  const values = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(date).filter(part => part.type !== "literal").map(part => [part.type, part.value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
}

// Minutes the zone is ahead of UTC at this instant (-180 for Brasília).
function offsetMinutes(date, timeZone = TIME_ZONE) {
  const local = parts(date, timeZone);
  return Math.round((Date.parse(`${local.date}T${local.time}:00Z`) - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}

// "2026-12-21" + "08:30" in the zone -> the UTC instant.
function zonedInstant(date, time, timeZone = TIME_ZONE) {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  const first = offsetMinutes(new Date(asUtc), timeZone);
  const second = offsetMinutes(new Date(asUtc - first * 60000), timeZone);
  return new Date(asUtc - second * 60000);
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

module.exports = { TIME_ZONE, parts, zonedInstant, addDays };
