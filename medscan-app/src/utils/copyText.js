import { Platform, Share } from "react-native";

// Copies on the web; on the phone opens the system share sheet, which has
// "Copiar" and the messaging apps.
export async function copyOrShare(text, title) {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return "copied";
  }
  await Share.share({ message: text, title });
  return "shared";
}

export async function shareText(text, title) {
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.share) {
    await navigator.share({ text, title });
    return "shared";
  }
  return copyOrShare(text, title);
}
