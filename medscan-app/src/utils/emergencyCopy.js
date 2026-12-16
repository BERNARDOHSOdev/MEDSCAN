// Copy of the emergency card kept on this device, so it opens without login
// and without internet from the welcome screen.
const KEY = "medscan.emergencyCard";
export async function readEmergencyCopy() {
  try { return typeof localStorage === "undefined" ? null : JSON.parse(localStorage.getItem(KEY) || "null"); } catch (_) { return null; }
}
export async function writeEmergencyCopy(card) {
  if (typeof localStorage === "undefined") return;
  if (card?.enabled) localStorage.setItem(KEY, JSON.stringify(card)); else localStorage.removeItem(KEY);
}
