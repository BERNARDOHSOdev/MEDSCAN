import { Platform } from "react-native";

// Address of the website that opens public pages (emergency card and links for
// a doctor). On the web it is the site itself; in the phone app it comes from
// EXPO_PUBLIC_WEB_URL, falling back to the published site.
export function webOrigin() {
  if (Platform.OS === "web" && typeof window !== "undefined") return window.location.origin;
  return (process.env.EXPO_PUBLIC_WEB_URL || "https://medscan-h9jq.onrender.com").replace(/\/$/, "");
}
export const emergencyUrl = publicId => `${webOrigin()}/emergencia/${publicId}`;
export const shareUrl = token => `${webOrigin()}/compartilhado/${token}`;
