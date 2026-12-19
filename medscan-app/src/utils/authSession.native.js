// Native builds keep the token only in memory (no secure storage module installed yet).
export const AUTH_KEY = "medscan.auth";
export function readSavedSession() { return null; }
export function clearSavedSession() {}
export function saveSession() { return false; }
