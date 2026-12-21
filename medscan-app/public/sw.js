/* MEDSCAN service worker: only shows reminders (Web Push) and handles taps.
   It has no "fetch" handler on purpose, so it never caches pages or API calls
   and cannot change how the app loads, updates or keeps the login. */
const API = new URL(self.location.href).searchParams.get("api") || "";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data ? event.data.text() : "" }; }
  const options = {
    body: data.body || "",
    tag: data.tag || "medscan",
    renotify: true,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    lang: "pt-BR",
    data: { url: data.url || "/", token: data.token || "", kind: data.kind || "" },
    actions: Array.isArray(data.actions) && API ? data.actions.slice(0, 2) : [],
    requireInteraction: data.kind === "medication"
  };
  event.waitUntil(self.registration.showNotification(data.title || "MEDSCAN", options));
});

async function openApp(path) {
  const url = new URL(path || "/", self.location.origin).href;
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const open = windows.find(client => new URL(client.url).origin === self.location.origin);
  if (open) {
    try { await open.focus(); } catch (_) { /* focus can be refused; navigate anyway */ }
    if ("navigate" in open) { try { await open.navigate(url); return; } catch (_) { /* uncontrolled page */ } }
    return;
  }
  await self.clients.openWindow(url);
}

async function runAction(action, data) {
  const response = await fetch(`${API}/push/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: data.token, action }) });
  if (!response.ok) throw new Error(String(response.status));
  const message = action === "take" ? "Dose registrada. Bom trabalho!" : "Certo, lembramos de novo em 10 minutos.";
  await self.registration.showNotification("MEDSCAN", { body: message, tag: "medscan-confirm", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", silent: true, data: { url: "/inicio" } });
}

self.addEventListener("notificationclick", event => {
  const notification = event.notification;
  const data = notification.data || {};
  notification.close();
  if ((event.action === "take" || event.action === "snooze") && data.token && API) {
    // If the API is asleep or the reminder expired, open the app instead.
    event.waitUntil(runAction(event.action, data).catch(() => openApp(data.url)));
    return;
  }
  event.waitUntil(openApp(data.url));
});
