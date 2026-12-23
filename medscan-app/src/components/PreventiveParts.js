// Pieces of "Exames preventivos em dia": the rectangular card that opens the
// panel, the ring at the top of the panel and the status tag.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { softShadow } from "./IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { PREVENTIVE_STATUS, preventiveSentence } from "../utils/preventiveExams";

const BAR = { ok: "#2FA88C", late: "#E0646A", todo: "#E5AB4C" };
const RING = { ok: "#5FE0BE", late: "#FF8F8F", todo: "#F7C873", ask: "rgba(255,255,255,0.34)" };
// "Em dia" first, as in the ring.
const doneFirst = items => [...items].reverse();

export function statusColors(status, colors, isDark) {
  return {
    ok: { color: colors.successText, backgroundColor: colors.successLight },
    late: isDark ? { color: "#FF9C9C", backgroundColor: "#3D1B1D" } : { color: "#B3262E", backgroundColor: "#FCE6E6" },
    todo: isDark ? { color: "#F5C472", backgroundColor: "#38290F" } : { color: "#85500A", backgroundColor: "#FCEFD6" },
    ask: { color: colors.text, backgroundColor: colors.border }
  }[status];
}

export function StatusTag({ status }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const tone = statusColors(status, colors, isDark), { label, icon } = PREVENTIVE_STATUS[status];
  return <View style={[styles.tag, { backgroundColor: tone.backgroundColor }]}><MaterialCommunityIcons name={icon} size={14} color={tone.color} /><Text style={[styles.tagText, { color: tone.color }]}>{label}</Text></View>;
}

export function PreventiveCard({ overview, onPress }) {
  const { colors, styles } = useAppTheme(createStyles);
  const known = overview && !overview.missing.length && overview.total > 0;
  const title = known ? `Exames em dia: ${overview.ok} de ${overview.total}` : "Exames preventivos";
  const text = overview ? preventiveSentence(overview) : "Veja quais fazer e quando repetir";
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${title}. ${text}. Abrir exames preventivos`} onPress={onPress} style={styles.card}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.title}>{title}</Text>
      {known ? <View style={styles.bars}>{doneFirst(overview.items).map(item => <View key={item.exam.id} style={[styles.bar, { backgroundColor: BAR[item.status] || colors.switchOff }]} />)}</View> : null}
      <Text style={styles.text}>{text}</Text>
    </View>
    <MaterialCommunityIcons name="chevron-right" size={24} color={colors.textMuted} />
  </TouchableOpacity>;
}

export function PreventiveRing({ overview, size = 112 }) {
  const { styles } = useAppTheme(createStyles);
  const stroke = 10, radius = (size - stroke) / 2, length = 2 * Math.PI * radius, part = length / overview.items.length;
  // A single exam draws the whole circle; otherwise each one gets a piece.
  const gap = overview.items.length > 1 ? stroke + 6 : 0;
  return <View accessibilityLabel={`${overview.ok} de ${overview.total} exames em dia`} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      {doneFirst(overview.items).map((item, index) => <Circle key={item.exam.id} cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={RING[item.status]} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${part - gap} ${length - part + gap}`} strokeDashoffset={-(index * part + gap / 2)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />)}
    </Svg>
    <Text style={styles.ringNumber}>{overview.ok}</Text><Text style={styles.ringText}>de {overview.total}</Text>
  </View>;
}

const createStyles = colors => StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 26, paddingVertical: 18, paddingHorizontal: 18, ...softShadow },
  title: { fontFamily, fontSize: 17, fontWeight: "600", letterSpacing: -0.2, color: colors.text },
  text: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 8 },
  bars: { flexDirection: "row", gap: 5, marginTop: 10 },
  bar: { flex: 1, height: 8, borderRadius: 8 },
  tag: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  tagText: { fontFamily, fontSize: 12.5, fontWeight: "600" },
  ringNumber: { fontFamily, fontSize: 32, lineHeight: 36, fontWeight: "600", color: "#FFFFFF" },
  ringText: { fontFamily, fontSize: 12.5, lineHeight: 15, color: "rgba(255,255,255,0.85)" }
});
