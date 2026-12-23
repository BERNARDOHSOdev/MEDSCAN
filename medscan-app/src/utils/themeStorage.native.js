import * as FileSystem from 'expo-file-system/legacy';
function themeFile(name = 'appearance') {
  if (!FileSystem.documentDirectory) throw new Error('Armazenamento indisponível');
  return `${FileSystem.documentDirectory}medscan-${name}.txt`;
}
export async function readTheme() {
  const file = themeFile();
  return (await FileSystem.getInfoAsync(file)).exists ? FileSystem.readAsStringAsync(file) : null;
}
export async function writeTheme(mode) { await FileSystem.writeAsStringAsync(themeFile(), mode); }
// "Visual simples", kept on this device like the theme.
export async function readSimpleView() {
  const file = themeFile('simple-view');
  return (await FileSystem.getInfoAsync(file)).exists && await FileSystem.readAsStringAsync(file) === 'on';
}
export async function writeSimpleView(on) { await FileSystem.writeAsStringAsync(themeFile('simple-view'), on ? 'on' : 'off'); }
