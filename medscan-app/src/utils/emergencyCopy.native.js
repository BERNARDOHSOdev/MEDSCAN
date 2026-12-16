import * as FileSystem from "expo-file-system/legacy";

const file = () => `${FileSystem.documentDirectory}medscan-emergency-card.json`;
export async function readEmergencyCopy() {
  try { return (await FileSystem.getInfoAsync(file())).exists ? JSON.parse(await FileSystem.readAsStringAsync(file())) : null; } catch (_) { return null; }
}
export async function writeEmergencyCopy(card) {
  if (card?.enabled) await FileSystem.writeAsStringAsync(file(), JSON.stringify(card));
  else await FileSystem.deleteAsync(file(), { idempotent: true });
}
