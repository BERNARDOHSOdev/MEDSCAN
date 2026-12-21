// Phone reminders use Web Push, which exists only in the installed web app (PWA).
export function pushSupport() { return { supported: false, reason: "native" }; }
export async function currentSubscription() { return null; }
export async function enablePush() { throw new Error("Os lembretes no celular funcionam pelo app instalado a partir do site."); }
export async function disablePush() {}
export async function forgetPushOnThisDevice() {}
