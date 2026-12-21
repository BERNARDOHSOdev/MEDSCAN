// Web Push for the installed app (PWA). The service worker (public/sw.js) is
// registered only when the person turns reminders on, never at startup.
import api, { API_URL, USE_COOKIE_AUTH } from "../api/client";

const SW_URL = `/sw.js?api=${encodeURIComponent(API_URL)}`;

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

// { supported, reason, permission } — reason explains why it cannot be used here.
export function pushSupport() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return { supported: false, reason: "unsupported" };
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIos() && !isStandalone()) return { supported: false, reason: "ios-install", permission: "default" };
  if (!hasApis) return { supported: false, reason: isIos() ? "ios-old" : "unsupported" };
  if (!window.isSecureContext) return { supported: false, reason: "insecure" };
  if (Notification.permission === "denied") return { supported: false, reason: "denied", permission: "denied" };
  return { supported: true, reason: "", permission: Notification.permission };
}

function keyBytes(base64) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}

function deviceLabel() {
  const agent = navigator.userAgent || "";
  if (/iPhone/.test(agent)) return "iPhone";
  if (/iPad/.test(agent)) return "iPad";
  if (/Android/.test(agent)) return "Android";
  if (/Windows/.test(agent)) return "Windows";
  if (/Mac/.test(agent)) return "Mac";
  return "Navegador";
}

async function existingRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  const registrations = await navigator.serviceWorker.getRegistrations();
  return registrations.find(item => (item.active || item.installing || item.waiting)?.scriptURL?.includes("/sw.js")) || null;
}

export async function currentSubscription() {
  try {
    const registration = await existingRegistration();
    return registration ? await registration.pushManager.getSubscription() : null;
  } catch (_) { return null; }
}

// Must start from a tap: iPhone only shows the permission prompt inside a user gesture.
export async function enablePush(publicKey) {
  if (!publicKey) throw new Error("Os lembretes no celular ainda não estão disponíveis.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "As notificações foram bloqueadas. Libere nas configurações do navegador ou do celular." : "Permissão não concedida.");
  const registration = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  const wanted = keyBytes(publicKey);
  const current = subscription?.options?.applicationServerKey;
  if (subscription && current && new Uint8Array(current).join() !== wanted.join()) { await subscription.unsubscribe(); subscription = null; }
  if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  await api.post("/push/subscribe", { subscription: subscription.toJSON(), label: deviceLabel() });
  return subscription;
}

// Keeps the server in step with this device (e.g. after the browser renewed it).
export async function refreshPush() {
  const subscription = await currentSubscription();
  if (subscription && Notification.permission === "granted") await api.post("/push/subscribe", { subscription: subscription.toJSON(), label: deviceLabel() });
  return subscription;
}

export async function disablePush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await api.post("/push/unsubscribe", { endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

// On logout this browser stops receiving the account's reminders. The session
// is passed in because logout clears the shared one right away.
export async function forgetPushOnThisDevice(token) {
  try {
    const subscription = await currentSubscription();
    if (!subscription) return;
    const auth = USE_COOKIE_AUTH ? { withCredentials: true, headers: { "X-Medscan-Session": "cookie" } } : token ? { headers: { Authorization: `Bearer ${token}` } } : null;
    if (auth) await api.post("/push/unsubscribe", { endpoint: subscription.endpoint }, { timeout: 4000, ...auth }).catch(() => {});
    await subscription.unsubscribe().catch(() => {});
  } catch (_) { /* logout continues */ }
}
