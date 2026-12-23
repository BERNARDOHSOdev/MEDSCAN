const KEY = 'medscan.appearance';
export async function readTheme() { return localStorage.getItem(KEY); }
export async function writeTheme(mode) { localStorage.setItem(KEY, mode); }
// "Visual simples", kept on this device like the theme.
const SIMPLE = 'medscan.simpleView';
export async function readSimpleView() { return localStorage.getItem(SIMPLE) === 'on'; }
export async function writeSimpleView(on) { localStorage.setItem(SIMPLE, on ? 'on' : 'off'); }
