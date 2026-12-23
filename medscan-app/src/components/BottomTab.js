import { useAppTheme } from "../context/ThemeContext";
import React, { useEffect, useRef, useState } from "react";
import { dialogBackdrop, dialogSheet, useDesktop } from "../utils/responsive";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fontFamily } from "../constants/theme";
import MedscanWordmark from "./MedscanWordmark";
import { LinearGradient } from "expo-linear-gradient";
import { kindColors } from "../utils/kindColors";

// Shortcuts behind the "+" button. newRecord asks the screen to open its form
// right away; vital signs open the list so the person picks which measurement.
const shortcuts = [
  { kind: "appointment", label: "Consulta", icon: "calendar-clock", route: "Appointments", params: { section: "appointment" } },
  { kind: "vital", label: "Sinal vital", icon: "heart-pulse", route: "Vitals", plain: true },
  { kind: "medication", label: "Remédio", icon: "pill", route: "Medications", params: { section: "medication" } },
  { kind: "symptom", label: "Sintoma", icon: "notebook-heart-outline", route: "SymptomDiary" },
  { kind: "lab", label: "Exame", icon: "test-tube", route: "ExamFiles" },
  { kind: "vaccine", label: "Vacina", icon: "needle", route: "Vaccination", params: { section: "vaccine" } },
  { kind: "cycle", label: "Menstruação", icon: "water-outline", route: "Cycle" },
  { kind: "allergy", label: "Alergia", icon: "shield-alert-outline", route: "Allergies", params: { section: "allergy" } }
];

function QuickAdd({ visible, onClose, navigation }) {
  const { colors, styles, isDark, simple } = useAppTheme(createStyles);
  const palette = kindColors(colors, isDark);
  const desktop = useDesktop();
  function go(item) {
    onClose();
    navigation.navigate(item.route, { ...(item.params || {}), personId: "self", ...(item.plain ? {} : { newRecord: Date.now() }) });
  }
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={[styles.backdrop, desktop && dialogBackdrop]}>
      <TouchableOpacity accessibilityLabel="Fechar" activeOpacity={1} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.sheet, desktop && dialogSheet]} accessibilityViewIsModal>
        {desktop ? <View style={{ height: 8 }} /> : <View style={styles.grabber} />}
        <View style={styles.sheetHeader}>
          <View style={{ flex: 1, gap: 2 }}><Text style={styles.sheetTitle}>Registrar</Text><Text style={styles.sheetSubtitle}>O que você quer anotar agora?</Text></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={styles.close}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></TouchableOpacity>
        </View>
        <View style={styles.shortcutGrid}>{shortcuts.map(item => {
          const color = palette[item.kind] || colors.primary;
          return <TouchableOpacity key={item.route} accessibilityRole="button" accessibilityLabel={`Registrar ${item.label.toLowerCase()}`} onPress={() => go(item)} style={styles.shortcut}>
            <View style={[styles.shortcutIcon, { backgroundColor: `${color}1F` }]}><MaterialCommunityIcons name={item.icon} size={24} color={color} /></View>
            <Text style={[styles.shortcutLabel, simple && { fontSize: 13, letterSpacing: -0.3 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{item.label}</Text>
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

// Same greens as the Início cards.
const PILL = {
  light: { deepA: "#0A2722", deepB: "#13493F", accent: "#0F7A66", accentSoft: "#DDF1EA", addBg: "#0F7A66", addInk: "#FFFFFF", glass: "rgba(255,255,255,0.78)", edge: null },
  dark: { deepA: "#0B2621", deepB: "#124A3F", accent: "#6FD8BC", accentSoft: "#14332C", addBg: "#1E7564", addInk: "#FFFFFF", glass: "rgba(16,26,29,0.86)", edge: "rgba(255,255,255,0.06)" }
};

export default function BottomTab({ navigation, active = "Home" }) {
  const { colors, styles, isDark, simple } = useAppTheme(createStyles);
  const pill = isDark ? PILL.dark : PILL.light;
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const [adding, setAdding] = useState(false);
  const quickAdd = <QuickAdd visible={adding} onClose={() => setAdding(false)} navigation={navigation} />;
  if (desktop) return <View style={styles.sidebar}>
    <View style={styles.logo}><MaterialCommunityIcons name="pulse" size={25} color={colors.primary} /><MedscanWordmark size={20} dark={colors.primary} light={colors.primaryMedium} /></View>
    <Text style={styles.menuCaption}>SEU ESPAÇO DE SAÚDE</Text>
    <TouchableOpacity accessibilityRole="button" onPress={() => setAdding(true)} style={[styles.sideAdd, { backgroundColor: pill.accentSoft }]}><MaterialCommunityIcons name="plus" size={20} color={pill.accent} /><Text style={[styles.sideAddText, { color: pill.accent }]}>Registrar</Text></TouchableOpacity>
    {[tabs[0], { route: "Analyze", label: "Conversar com IA", icon: "creation" }, ...tabs.slice(1), { route: "Notifications", label: "Notificações", icon: "bell-outline" }].map(tab => { const on = active === tab.route; const inner = <><MaterialCommunityIcons name={tab.icon} size={21} color={on ? "#FFFFFF" : colors.textMuted} /><Text style={[styles.navLabel, on && { color: "#FFFFFF" }]}>{tab.label}</Text></>; return <TouchableOpacity key={tab.route} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => navigation.navigate(tab.route)} style={on ? null : styles.navItem}>{on ? <LinearGradient colors={[pill.deepB, pill.deepA]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.navItem}>{inner}</LinearGradient> : inner}</TouchableOpacity>; })}
    <View style={styles.sidebarFoot}><MaterialCommunityIcons name="heart-outline" size={20} color={colors.primary} /><Text style={styles.footText}>{"Seu cuidado,\nmais perto."}</Text></View>
    {quickAdd}
  </View>;
  // Floating translucent pill, as in the approved prototype. Each screen draws
  // its own bar, so the bar remembers the tab that was active before: on the
  // new screen that tab shrinks back to an icon while the new one grows into
  // the dark green pill with its name.
  const items = [...tabs.slice(0, 2), { add: true }, ...tabs.slice(2)];
  // "Visual simples": every icon keeps its name under it.
  if (simple) return <View style={[styles.shell, styles.simpleShell, { bottom: Math.max(insets.bottom, 14) }]}>
    {items.map(tab => { if (tab.add) return <AddButton key="add" pill={pill} styles={styles} onPress={() => setAdding(true)} />;
      const on = tab.route === active, color = on ? pill.accent : colors.textMuted;
      return <TouchableOpacity key={tab.route} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tab.label} onPress={() => navigation.navigate(tab.route)} style={[styles.simpleTab, on && { backgroundColor: pill.accentSoft }]}>
        <MaterialCommunityIcons name={on ? tab.activeIcon || tab.icon : tab.icon} size={24} color={color} />
        <Text style={[styles.simpleLabel, { color }, on && { fontWeight: "700" }]} numberOfLines={1}>{tab.label}</Text>
      </TouchableOpacity>; })}
    {quickAdd}
  </View>;
  return (
    <View style={[styles.shell, { bottom: Math.max(insets.bottom, 14), backgroundColor: pill.glass }, pill.edge && { borderColor: pill.edge, shadowColor: "#000000", shadowOpacity: 0.45 }, Platform.OS === "web" && { backdropFilter: "saturate(1.6) blur(22px)", WebkitBackdropFilter: "saturate(1.6) blur(22px)" }]}>
      <TabPill items={items} active={active} pill={pill} colors={colors} styles={styles} navigation={navigation} onAdd={() => setAdding(true)} />
      {quickAdd}
    </View>
  );
}

let lastActive = null;

function TabPill({ items, active, pill, colors, styles, navigation, onAdd }) {
  const previous = useRef(lastActive !== active ? lastActive : null).current;
  const progress = useRef(new Animated.Value(previous ? 0 : 1)).current;
  useEffect(() => {
    lastActive = active;
    if (!previous) return undefined;
    let cancelled = false;
    const run = reduce => {
      if (cancelled) return;
      if (reduce) { progress.setValue(1); return; }
      Animated.spring(progress, { toValue: 1, friction: 7, tension: 70, useNativeDriver: false }).start();
    };
    const check = AccessibilityInfo.isReduceMotionEnabled?.();
    if (check?.then) check.then(run, () => run(false)); else run(false);
    return () => { cancelled = true; };
  }, [active, previous, progress]);
  return items.map(tab => {
    if (tab.add) return <AddButton key="add" pill={pill} styles={styles} onPress={onAdd} />;
    const level = tab.route === active ? progress : tab.route === previous ? progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : null;
    return <TabItem key={tab.route} tab={tab} level={level} selected={tab.route === active} pill={pill} colors={colors} styles={styles} onPress={() => navigation.navigate(tab.route)} />;
  });
}

function usePressScale() {
  const scale = useRef(new Animated.Value(1)).current;
  const to = value => Animated.spring(scale, { toValue: value, friction: 5, tension: 160, useNativeDriver: Platform.OS !== "web" }).start();
  return { scale, onPressIn: () => to(0.9), onPressOut: () => to(1) };
}

function AddButton({ pill, styles, onPress }) {
  const press = usePressScale();
  const turn = useRef(new Animated.Value(0)).current;
  function open() {
    turn.setValue(0);
    Animated.timing(turn, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.6)), useNativeDriver: Platform.OS !== "web" }).start();
    onPress();
  }
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
  return <Pressable accessibilityRole="button" accessibilityLabel="Registrar" accessibilityHint="Abre atalhos para registrar consulta, sinal vital, remédio e outros" onPress={open} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
    <Animated.View style={[styles.addButton, { backgroundColor: pill.addBg, transform: [{ scale: press.scale }, { rotate }] }]}>
      <MaterialCommunityIcons name="plus" size={26} color={pill.addInk} />
    </Animated.View>
  </Pressable>;
}

const LABEL_WIDTH = 96;

function TabItem({ tab, level, selected, pill, colors, styles, onPress }) {
  const press = usePressScale();
  const on = level || (selected ? 1 : 0);
  const anim = typeof on !== "number";
  const pick = (from, to) => anim ? on.interpolate({ inputRange: [0, 1], outputRange: [from, to], extrapolate: "clamp" }) : on ? to : from;
  const iconColor = selected ? "#FFFFFF" : colors.textMuted;
  // The icon of the tab that is leaving stays white until the pill under it
  // has mostly faded, then switches to the muted grey.
  const leaving = anim && !selected;
  return <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={tab.label}>
    <Animated.View style={[styles.tabItem, { paddingHorizontal: pick(12, 16), transform: [{ scale: press.scale }] }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: pick(0, 1) }]}>
        <LinearGradient colors={[pill.deepB, pill.deepA]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tabGlow} />
      </Animated.View>
      <View>
        <MaterialCommunityIcons name={selected ? tab.activeIcon || tab.icon : tab.icon} size={selected ? 21 : 24} color={iconColor} />
        {leaving ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: pick(0, 1) }]}><MaterialCommunityIcons name={tab.icon} size={24} color="#FFFFFF" /></Animated.View> : null}
      </View>
      <Animated.View style={{ maxWidth: pick(0, LABEL_WIDTH), marginLeft: pick(0, 7), opacity: pick(0, 1), overflow: "hidden" }}>
        <Text style={styles.activeLabel} numberOfLines={1}>{tab.label}</Text>
      </Animated.View>
    </Animated.View>
  </Pressable>;
}

const createStyles = (colors) => StyleSheet.create({
  sidebar: { position: "fixed", left: 0, top: 0, bottom: 0, width: 240, backgroundColor: colors.surface, padding: 22, borderRightWidth: 1, borderColor: colors.border, gap: 8 },
  logo: { flexDirection: "row", gap: 9, alignItems: "center", paddingVertical: 16, marginBottom: 32 },
  menuCaption: { fontFamily, fontSize: 9, letterSpacing: 1.2, color: colors.textMuted, marginBottom: 14 },
  navItem: { flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 14, borderRadius: 999 },
  navLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  sidebarFoot: { marginTop: "auto", padding: 18, borderRadius: 18, backgroundColor: colors.background, gap: 10 },
  footText: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.primary },
  shell: {
    position: "absolute",
    width: "92%",
    maxWidth: 444,
    alignSelf: "center",
    height: 66,
    borderRadius: 999,
    backgroundColor: colors.surface,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: "#0A2722",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 30,
    elevation: 8
  },
  simpleShell: { width: "94%", height: 74, paddingHorizontal: 7 },
  simpleTab: { flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 46, height: 60, borderRadius: 30, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", gap: 2 },
  simpleLabel: { fontFamily, fontSize: 11, fontWeight: "500", letterSpacing: -0.2 },
  tabItem: { minWidth: 48, height: 48, borderRadius: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  tabGlow: { flex: 1, borderRadius: 24 },
  activeLabel: { fontFamily, fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  addButton: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  sideAdd: { flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 14, borderRadius: 999, marginBottom: 10 },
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
  shortcutIcon: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  shortcutLabel: { fontFamily, fontSize: 12.5, fontWeight: "600", color: colors.text },
});

