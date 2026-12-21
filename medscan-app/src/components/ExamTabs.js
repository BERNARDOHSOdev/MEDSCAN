// "Arquivos | Resultados": the two sides of the person's exams.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop } from "../utils/responsive";
import { PALETTE } from "./IosKit";

export default function ExamTabs({ active, onChange }) {
  const { styles, isDark } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const on = { backgroundColor: (isDark ? PALETTE.dark : PALETTE.light).deepB };
  return <View accessibilityRole="tablist" style={[styles.tabs, desktop && { width: 300 }]}>{[["files", "Arquivos"], ["results", "Resultados"]].map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected: active === id }} onPress={() => active !== id && onChange(id)} style={[styles.tab, active === id && on]}><Text style={[styles.text, active === id && { color: "#FFFFFF" }]}>{label}</Text></TouchableOpacity>)}</View>;
}

const createStyles = colors => StyleSheet.create({
  tabs: { flexDirection: "row", padding: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tab: { flex: 1, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  text: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.textMuted }
});
