// Keeps the sign-in on this browser/PWA so reopening the app does not ask for the password again.
// "Manter conectado" uses localStorage (survives closing the app); otherwise sessionStorage
// (survives a reload, ends when the tab/app is closed). The server still expires a token after
// a period without use and "Sair em todos os aparelhos" revokes every saved session.
export const AUTH_KEY = "medscan.auth";

function store(kind) {
  try {
    const target = globalThis[kind];
    return target && typeof target.getItem === "function" ? target : null;
  } catch (_) { return null; } // Access can throw when storage is blocked.
}

function parse(raw) {
  try {
    const value = JSON.parse(raw);
    return value && typeof value.token === "string" && value.token && value.user && typeof value.user === "object" ? value : null;
  } catch (_) { return null; }
}

export function readSavedSession() {
  for (const kind of ["localStorage", "sessionStorage"]) {
    const target = store(kind);
    const raw = target?.getItem(AUTH_KEY);
    if (!raw) continue;
    const session = parse(raw);
    if (session) return { token: session.token, user: session.user, remember: kind === "localStorage" };
    target.removeItem(AUTH_KEY);
  }
  return null;
}

export function clearSavedSession() {
  for (const kind of ["localStorage", "sessionStorage"]) {
    try { store(kind)?.removeItem(AUTH_KEY); } catch (_) { /* ignore */ }
  }
}

export function saveSession(token, user, remember = true) {
  clearSavedSession();
  if (!token || !user) return false;
  // Only what is needed to reopen the app: the token and the account basics shown on screen.
  const value = JSON.stringify({ token, user: { id: user.id, name: user.name, email: user.email, age: user.age, whatsapp: user.whatsapp || "", sex: user.sex || "", createdAt: user.createdAt } });
  try {
    const target = store(remember ? "localStorage" : "sessionStorage");
    if (!target) return false;
    target.setItem(AUTH_KEY, value);
    return true;
  } catch (_) { return false; }
}
