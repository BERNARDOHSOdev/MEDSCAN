import { Platform, useWindowDimensions } from 'react-native';
export function useDesktop() { const { width } = useWindowDimensions(); return Platform.OS === 'web' && width >= 1100; }
// Enough room for two columns beside the sidebar.
export function useWide() { const { width } = useWindowDimensions(); return Platform.OS === 'web' && width >= 1240; }
export const desktopPage = { paddingLeft: 240 };
export const desktopContent = { maxWidth: 1200, padding: 32, paddingBottom: 48 };
// Same page width and margins as Início, Prontuário, Monitorar and Perfil.
export const desktopWide = { maxWidth: 1160, paddingTop: 34, paddingHorizontal: 32, paddingBottom: 48, gap: 18 };
// Bottom sheets become centered dialogs on a computer.
export const dialogBackdrop = { justifyContent: "center", padding: 24 };
export const dialogSheet = { borderRadius: 28, overflow: "hidden" };
