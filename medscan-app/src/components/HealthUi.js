// Shared building blocks for the diary, sharing and privacy screens. They follow
// the iOS-like look of the vital signs screen: plain header, grouped white
// cards, a floating "Registrar" button and bottom sheets for forms.
import React from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { desktopPage, desktopWide, dialogBackdrop, dialogSheet, useDesktop } from "../utils/responsive";
import BottomTab from "./BottomTab";
import Header, { HeaderAction } from "./Header";

export function Screen({ navigation, title, subtitle, onBack, children, fab, tab = "History", scrollRef, bottomTab = true, narrow = false, right }) {
  const { styles } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const back = onBack || (() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate(bottomTab ? "History" : "Welcome"));
  // Same green header card as the medicines, appointments and vaccines screens.
  return <SafeAreaView style={[styles.safe, desktop && bottomTab && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, !bottomTab && { paddingBottom: 48 }, desktop && desktopWide, desktop && narrow && { maxWidth: 720 }]} keyboardShouldPersistTaps="handled">
      <Header title={title} subtitle={subtitle} onBack={back} right={desktop && fab ? <>{right}<HeaderAction label={fab.label} text={fab.text || "Registrar"} icon={fab.icon} color={fab.color} onPress={fab.onPress} /></> : right} showBell={false} />
      {children}
    </ScrollView>
    {fab && !desktop ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={fab.label} onPress={fab.onPress} style={[styles.fab, !bottomTab && { bottom: 28 }]}><MaterialCommunityIcons name={fab.icon || "plus"} size={22} color={styles.fabText.color} /><Text style={styles.fabText}>{fab.text || "Registrar"}</Text></TouchableOpacity> : null}
    {bottomTab ? <BottomTab navigation={navigation} active={tab} /> : null}
  </SafeAreaView>;
}

export function SectionLabel({ children, action }) {
  const { styles } = useAppTheme(createStyles);
  return <View style={styles.sectionRow}><Text style={styles.section}>{children}</Text>{action}</View>;
}

export function Card({ children, style, padded = true }) {
  const { styles } = useAppTheme(createStyles);
  return <View style={[styles.card, padded && { padding: 16 }, style]}>{children}</View>;
}

export function IconBubble({ icon, color, size = 44 }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: "center", justifyContent: "center", backgroundColor: `${color}22` }}><MaterialCommunityIcons name={icon} size={size * 0.48} color={color} /></View>;
}

export function ListRow({ icon, color, title, subtitle, onPress, right, first, accessibilityLabel }) {
  const { colors, styles } = useAppTheme(createStyles);
  const Wrapper = onPress ? TouchableOpacity : View;
  return <Wrapper accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.row, !first && styles.divider]}>
    {icon ? <IconBubble icon={icon} color={color || colors.primary} size={40} /> : null}
    <View style={{ flex: 1, gap: 2 }}><Text style={styles.rowTitle}>{title}</Text>{subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}</View>
    {right}
    {onPress && !right ? <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} /> : null}
  </Wrapper>;
}

export function Empty({ icon, title, text, action }) {
  const { colors, styles } = useAppTheme(createStyles);
  return <View style={styles.empty}><IconBubble icon={icon} color={colors.primary} size={56} /><Text style={styles.emptyTitle}>{title}</Text><Text style={[styles.muted, { textAlign: "center" }]}>{text}</Text>{action}</View>;
}

export function Loading() {
  const { colors } = useAppTheme();
  return <ActivityIndicator color={colors.primary} style={{ paddingVertical: 40 }} />;
}

// Color for a status tone ("red", "amber", "green", "gray") in the current theme.
export const toneColor = (tone, colors) => ({ red: colors.danger, amber: colors.alertText, green: colors.successText, gray: colors.textMuted, blue: colors.info }[tone] || colors.textMuted);

export function Pill({ label, color, icon }) {
  const { styles } = useAppTheme(createStyles);
  return <View style={[styles.pill, { backgroundColor: `${color}1F` }]}>{icon ? <MaterialCommunityIcons name={icon} size={12} color={color} /> : null}<Text style={[styles.pillText, { color }]}>{label}</Text></View>;
}

export function Field({ label, hint, value, onChangeText, placeholder, keyboardType, multiline, secureTextEntry, autoCapitalize, maxLength, style, editable = true }) {
  const { colors, styles } = useAppTheme(createStyles);
  return <View style={[{ gap: 6 }, style]}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <TextInput accessibilityLabel={label || placeholder} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.textMuted} keyboardType={keyboardType} multiline={multiline} secureTextEntry={secureTextEntry} autoCapitalize={autoCapitalize} maxLength={maxLength} editable={editable} style={[styles.input, !editable && { opacity: 0.6 }, multiline && { minHeight: 88, textAlignVertical: "top", paddingTop: 12 }]} />
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>;
}

export function Chips({ options, value, onChange, multiple = false, color, scroll = false }) {
  const { colors, styles } = useAppTheme(createStyles);
  const tint = color || colors.primary;
  const selected = id => multiple ? value.includes(id) : value === id;
  const toggle = id => multiple ? onChange(selected(id) ? value.filter(item => item !== id) : [...value, id]) : onChange(selected(id) ? "" : id);
  const Wrapper = scroll ? ScrollView : View;
  return <Wrapper {...(scroll ? { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: [styles.chips, { flexWrap: "nowrap" }] } : { style: styles.chips })}>{options.map(option => <TouchableOpacity key={option.id} accessibilityRole={multiple ? "checkbox" : "radio"} accessibilityState={multiple ? { checked: selected(option.id) } : { selected: selected(option.id) }} onPress={() => toggle(option.id)} style={[styles.chip, selected(option.id) && { backgroundColor: tint, borderColor: tint }]}>
    {option.icon ? <MaterialCommunityIcons name={option.icon} size={15} color={selected(option.id) ? colors.surface : tint} /> : null}
    <Text style={[styles.chipText, selected(option.id) && { color: colors.surface }]}>{option.label}</Text>
  </TouchableOpacity>)}</Wrapper>;
}

export function Segmented({ options, value, onChange }) {
  const { colors, styles } = useAppTheme(createStyles);
  return <View style={styles.segmented}>{options.map(option => <TouchableOpacity key={option.id} accessibilityRole="tab" accessibilityState={{ selected: value === option.id }} onPress={() => onChange(option.id)} style={[styles.segment, value === option.id && { backgroundColor: colors.surface, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 }]}><Text style={[styles.segmentText, value === option.id && { color: colors.text }]}>{option.label}</Text></TouchableOpacity>)}</View>;
}

export function PrimaryButton({ title, onPress, loading, disabled, icon, variant = "primary", color }) {
  const { colors, styles } = useAppTheme(createStyles);
  const tint = color || (variant === "danger" ? colors.danger : colors.primary);
  const filled = variant !== "soft";
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }} disabled={disabled || loading} onPress={onPress} style={[styles.button, filled ? { backgroundColor: tint } : { backgroundColor: `${tint}1A` }, (disabled || loading) && { opacity: 0.55 }]}>
    {loading ? <ActivityIndicator color={filled ? colors.surface : tint} /> : <>{icon ? <MaterialCommunityIcons name={icon} size={19} color={filled ? colors.surface : tint} /> : null}<Text style={[styles.buttonText, { color: filled ? colors.surface : tint }]}>{title}</Text></>}
  </TouchableOpacity>;
}

export function Sheet({ visible, title, onClose, children, footer, busy }) {
  const desktop = useDesktop();
  const { colors, styles } = useAppTheme(createStyles);
  return <Modal visible={visible} transparent animationType={desktop ? "fade" : "slide"} onRequestClose={() => !busy && onClose()}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.backdrop, desktop && dialogBackdrop]}>
      <TouchableOpacity accessibilityLabel="Fechar" activeOpacity={1} style={desktop ? StyleSheet.absoluteFill : { flex: 1, alignSelf: "stretch" }} onPress={() => !busy && onClose()} />
      <SafeAreaView edges={["bottom"]} style={[styles.sheet, desktop && dialogSheet]}>
        {desktop ? <View style={{ height: 8 }} /> : <View style={styles.grabber} />}
        <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{title}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={onClose} style={styles.close}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></TouchableOpacity></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>{children}</ScrollView>
        {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

export function ErrorText({ children }) {
  const { styles } = useAppTheme(createStyles);
  return children ? <Text accessibilityRole="alert" style={styles.error}>{children}</Text> : null;
}

export function Footnote({ children }) {
  const { styles } = useAppTheme(createStyles);
  return <Text style={styles.footnote}>{children}</Text>;
}

export const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 8, width: "100%", maxWidth: 720, alignSelf: "center" },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontFamily, fontSize: 18, fontWeight: "700", color: colors.text },
  headerSubtitle: { fontFamily, fontSize: 12, color: colors.textMuted, marginTop: 2, textAlign: "center" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 16, paddingBottom: 170, gap: 14 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  section: { fontFamily, fontSize: 11, fontWeight: "600", letterSpacing: 1.3, color: colors.textMuted },
  card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 68 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 28, paddingHorizontal: 20 },
  emptyTitle: { fontFamily, fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, alignSelf: "flex-start" },
  pillText: { fontFamily, fontSize: 12, fontWeight: "700" },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  input: { fontFamily, fontSize: 16, color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, minHeight: 38 },
  chipText: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  segmented: { flexDirection: "row", backgroundColor: colors.border, borderRadius: 12, padding: 3 },
  segment: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 10 },
  segmentText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.textMuted },
  button: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", borderRadius: 16, minHeight: 52, paddingHorizontal: 18 },
  buttonText: { fontFamily, fontSize: 16, fontWeight: "700" },
  backdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: "rgba(10,35,30,0.45)" },
  sheet: { width: "100%", maxWidth: 640, maxHeight: "92%", backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginTop: 8 },
  sheetHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6, gap: 12 },
  sheetTitle: { flex: 1, fontFamily, fontSize: 20, fontWeight: "700", color: colors.text },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  sheetBody: { padding: 20, paddingTop: 10, gap: 18 },
  sheetFooter: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 10 },
  error: { fontFamily, fontSize: 13, color: colors.danger, lineHeight: 19 },
  footnote: { fontFamily, fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 17, paddingHorizontal: 12 },
  fab: { position: "absolute", right: 18, bottom: 96, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 28, paddingHorizontal: 18, paddingVertical: 14, shadowColor: "#075E52", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  fabText: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.surface }
});
