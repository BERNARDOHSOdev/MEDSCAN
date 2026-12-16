import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

// On the phone the export is written to a temporary file and handed to the
// share sheet (Salvar em Arquivos, Drive, e-mail…), then removed.
export async function downloadJson(data, filename) {
  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(data, null, 2));
  try { await Sharing.shareAsync(uri, { mimeType: "application/json", dialogTitle: "Salvar meus dados" }); }
  finally { await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); }
}
