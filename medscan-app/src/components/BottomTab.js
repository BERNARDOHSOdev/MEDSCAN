import { useAppTheme } from "../context/ThemeContext";
import React, { useState } from "react";
import { useDesktop } from "../utils/responsive";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fontFamily } from "../constants/theme";
import MedscanWordmark from "./MedscanWordmark";
import { kindColors } from "../utils/kindColors";

// Shortcuts behind the "+" button. newRecord asks the screen to open its form
// right away; vital signs open the list so the person picks which measurement.
const shortcuts = [
  { kind: "appointment", label: "Consulta", icon: "calendar-clock", route: "Appointments", params: { section: "appointment" } },
  { kind: "vital", label: "Sinal vital", icon: "heart-pulse", route: "Vitals", plain: true },
  { kind: "medication", label: "Remédio", icon: "pill", route: "Medications", params: { section: "medication" } },
  { kind: "symptom", label: "Sintoma", icon: "notebook-heart-outline", route: "SymptomDiary" },
  { kind: "lab", label: "Exame", icon: "test-tube", route: "LabResults" },
  { kind: "vaccine", label: "Vacina", icon: "needle", route: "Vaccination", params: { section: "vaccine" } },
  { kind: "cycle", label: "Menstruação", icon: "water-outline", route: "Cycle" },
  { kind: "allergy", label: "Alergia", icon: "shield-alert-outline", route: "Allergies", params: { section: "allergy" } }
];

function QuickAdd({ visible, onClose, navigation }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const palette = kindColors(colors, isDark);
  function go(item) {
    onClose();
    navigation.navigate(item.route, { ...(item.params || {}), personId: "self", ...(item.plain ? {} : { newRecord: Date.now() }) });
  }
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <TouchableOpacity accessibilityLabel="Fechar" activeOpacity={1} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.sheet} accessibilityViewIsModal>
        <View style={styles.grabber} />
        <View style={styles.sheetHeader}>
          <View style={{ flex: 1, gap: 2 }}><Text style={styles.sheetTitle}>Registrar</Text><Text style={styles.sheetSubtitle}>O que você quer anotar agora?</Text></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={styles.close}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></TouchableOpacity>
        </View>
        <View style={styles.shortcutGrid}>{shortcuts.map(item => {
          const color = palette[item.kind] || colors.primary;
          return <TouchableOpacity key={item.route} accessibilityRole="button" accessibilityLabel={`Registrar ${item.label.toLowerCase()}`} onPress={() => go(item)} style={styles.shortcut}>
            <View style={[styles.shortcutIcon, { backgroundColor: `${color}1F` }]}><MaterialCommunityIcons name={item.icon} size={24} color={color} /></View>
            <Text style={styles.shortcutLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{item.label}</Text>
          </TouchableOpacity>;
        })}</View>
      </View>
    </View>
  </Modal>;
}

const tabs = [
  { route: "Home", label: "Início", icon: "home-outline", activeIcon: "home" },
  { route: "History", label: "Prontuário", icon: "file-document-outline", activeIcon: "file-document" },
  { route: "Monitoring", label: "Monitorar", icon: "heart-pulse" },
  { route: "Profile", label: "Perfil", icon: "account-outline" }
];

export default function BottomTab({ navigation, active = "Home" }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const [adding, setAdding] = useState(false);
  const quickAdd = <QuickAdd visible={adding} onClose={() => setAdding(false)} navigation={navigation} />;
  if (desktop) return <View style={styles.sidebar}>
    <View style={styles.logo}><MaterialCommunityIcons name="pulse" size={25} color={colors.primary} /><MedscanWordmark size={20} dark={colors.primary} light={colors.primaryMedium} /></View>
    <Text style={styles.menuCaption}>SEU ESPAÇO DE SAÚDE</Text>
    <TouchableOpacity accessibilityRole="button" onPress={() => setAdding(true)} style={styles.sideAdd}><MaterialCommunityIcons name="plus" size={20} color={styles.sideAddText.color} /><Text style={styles.sideAddText}>Registrar</Text></TouchableOpacity>
    {[tabs[0], { route: "Analyze", label: "Conversar com IA", icon: "creation" }, ...tabs.slice(1), { route: "Notifications", label: "Notificações", icon: "bell-outline" }].map(tab => <TouchableOpacity key={tab.route} accessibilityRole="tab" accessibilityState={{ selected: active === tab.route }} onPress={() => navigation.navigate(tab.route)} style={[styles.navItem, active === tab.route && styles.selectedNav]}><MaterialCommunityIcons name={tab.icon} size={21} color={active === tab.route ? colors.white : colors.primary} /><Text style={[styles.navLabel, active === tab.route && { color: colors.white }]}>{tab.label}</Text></TouchableOpacity>)}
    <View style={styles.sidebarFoot}><MaterialCommunityIcons name="heart-outline" size={20} color={colors.primary} /><Text style={styles.footText}>{"Seu cuidado,\nmais perto."}</Text></View>
    {quickAdd}
  </View>;
  const items = [...tabs.slice(0, 2), { add: true }, ...tabs.slice(2)];
  return (
    <View style={[styles.shell, { bottom: Math.max(insets.bottom, 12) }]}>
      {items.map((tab) => {
        if (tab.add) return <View key="add" style={styles.addSlot}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Registrar" accessibilityHint="Abre atalhos para registrar consulta, sinal vital, remédio e outros" onPress={() => setAdding(true)} activeOpacity={0.85} style={styles.addButton}>
            <MaterialCommunityIcons name="plus" size={30} color={styles.addIcon.color} />
          </TouchableOpacity>
        </View>;
        const isActive = active === tab.route;
        return (
          <TouchableOpacity
            key={tab.route}
            onPress={() => {
              navigation.navigate(tab.route);
            }}
            activeOpacity={0.82}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            style={[styles.item, isActive && styles.activeItem]}
          >
            <MaterialCommunityIcons
              name={tab.route === "Home" ? "home" : isActive ? tab.activeIcon || tab.icon : tab.icon}
              size={isActive ? 26 : 24}
              color={isActive ? colors.primary : isDark ? "#B9C9C5" : colors.textMuted}
            />
            <Text
              style={[styles.label, isActive && styles.activeLabel]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
      {quickAdd}
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  sidebar: { position: "fixed", left: 0, top: 0, bottom: 0, width: 240, backgroundColor: colors.surface, padding: 22, borderRightWidth: 1, borderColor: colors.border, gap: 8 },
  logo: { flexDirection: "row", gap: 9, alignItems: "center", paddingVertical: 16, marginBottom: 32 },
  menuCaption: { fontFamily, fontSize: 9, letterSpacing: 1.2, color: colors.textMuted, marginBottom: 14 },
  navItem: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, borderRadius: 12 },
  selectedNav: { backgroundColor: colors.hero },
  navLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  sidebarFoot: { marginTop: "auto", padding: 18, borderRadius: 18, backgroundColor: colors.background, gap: 10 },
  footText: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.primary },
  shell: {
    position: "absolute",
    width: "94%",
    maxWidth: 480,
    alignSelf: "center",
    minHeight: 76,
    borderRadius: 42,
    backgroundColor: colors.surface,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "#071917",
    shadowOffset: { width: 0, height: 9 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8
  },
  item: {
    flex: 1,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 32,
    minWidth: 0
  },
  activeItem: { backgroundColor: colors.selectedSurface },
  label: {
    fontFamily, fontSize: 11.5,
    color: colors.textMuted,
    fontWeight: "600",
    letterSpacing: 0
  },
  addSlot: { width: 70, alignItems: "center", justifyContent: "center" },
  addButton: {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    shadowColor: "#075E52", shadowOpacity: 0.32, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6
  },
  addIcon: { color: colors.surface },
  sideAdd: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 46, borderRadius: 14, backgroundColor: colors.primary, marginBottom: 10 },
  sideAddText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.surface },
  backdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: "rgba(10,35,30,0.45)" },
  sheet: { width: "100%", maxWidth: 560, backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 34 },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginTop: 8 },
  sheetHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 12 },
  sheetTitle: { fontFamily, fontSize: 20, fontWeight: "700", color: colors.text },
  sheetSubtitle: { fontFamily, fontSize: 13, color: colors.textMuted },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  shortcutGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, paddingTop: 6, rowGap: 8 },
  shortcut: { width: "25%", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16 },
  shortcutIcon: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  shortcutLabel: { fontFamily, fontSize: 12.5, fontWeight: "600", color: colors.text },
  activeLabel: {
    color: colors.primary,
    fontWeight: "700"
  }
});

