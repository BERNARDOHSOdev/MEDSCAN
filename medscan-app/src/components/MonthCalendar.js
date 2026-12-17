// Month calendar and summary card shared by the cycle and appointments screens,
// so both pages that work with dates look the same. Each page passes its own
// accent color (rose for the cycle, blue for appointments) and decides how each
// day is marked.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { MONTH_NAMES, isoDay, monthGrid } from "../utils/healthDates";

const WEEK = ["D", "S", "T", "Q", "Q", "S", "S"];

// Text color that reads well on top of a filled accent circle.
export const onAccent = (colors, isDark) => isDark ? colors.background : "#FFFFFF";

// Top summary: a ring with a short value on the left and a headline on the right.
export function CalendarHero({ color, ringTop, ringValue, ringCaption, label, title, text, onPress, accessibilityLabel }) {
  const { styles } = useAppTheme(createStyles);
  const Wrapper = onPress ? TouchableOpacity : View;
  return <Wrapper accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.hero, { backgroundColor: `${color}14`, borderColor: `${color}33` }]}>
    <View style={[styles.ring, { borderColor: color }]}>
      <Text style={[styles.ringSmall, { color }]}>{ringTop}</Text>
      <Text style={[styles.ringValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{ringValue}</Text>
      {ringCaption ? <Text style={styles.ringCaption}>{ringCaption}</Text> : null}
    </View>
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={styles.heroTitle}>{title}</Text>
      {text ? <Text style={styles.muted}>{text}</Text> : null}
    </View>
  </Wrapper>;
}

// marks(day) returns { fill, dashed, tint, dot, label } for one day, or null.
// month is { year, month } with month counted from 0.
export function MonthCalendar({ color, month, onShift, onToday, selected, onSelect, marks = () => null, legend = [], overline }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const today = isoDay();
  const grid = monthGrid(month.year, month.month);
  const ink = onAccent(colors, isDark);
  const showToday = onToday && !(month.year === new Date().getFullYear() && month.month === new Date().getMonth() && (!selected || selected === today));
  return <View style={styles.card}>
    <View style={styles.head}>
      <View style={{ flex: 1, gap: 3 }}>
        {overline ? <Text style={styles.overline}>{overline}</Text> : null}
        <Text style={styles.monthTitle}>{MONTH_NAMES[month.month]} {month.year}</Text>
      </View>
      {showToday ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ir para hoje" onPress={onToday} style={[styles.todayButton, { backgroundColor: `${color}1A` }]}><Text style={[styles.todayText, { color }]}>Hoje</Text></TouchableOpacity> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => onShift(-1)} style={styles.arrow}><MaterialCommunityIcons name="chevron-left" size={22} color={colors.text} /></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => onShift(1)} style={styles.arrow}><MaterialCommunityIcons name="chevron-right" size={22} color={colors.text} /></TouchableOpacity>
    </View>
    <View style={styles.week}>{WEEK.map((day, index) => <Text key={index} style={styles.weekDay}>{day}</Text>)}</View>
    <View style={styles.grid}>{grid.map(cell => {
      const mark = marks(cell.day) || {};
      const isToday = cell.day === today;
      const isSelected = cell.day === selected;
      const filled = mark.fill || isSelected;
      const dotColor = filled ? ink : color;
      return <TouchableOpacity key={cell.day} accessibilityRole="button" accessibilityState={{ selected: isSelected }} accessibilityLabel={`${cell.date} de ${MONTH_NAMES[Number(cell.day.slice(5, 7)) - 1].toLowerCase()}${isToday ? ", hoje" : ""}${mark.label ? `, ${mark.label}` : ""}`} disabled={!onSelect} onPress={() => onSelect?.(cell.day)} style={styles.cell}>
        <View style={[styles.dayDot,
          mark.tint && { backgroundColor: `${mark.tint}22` },
          mark.dashed && { borderWidth: 1.5, borderColor: color, borderStyle: "dashed" },
          isToday && !filled && !mark.dashed && { borderWidth: 1.5, borderColor: color },
          filled && { backgroundColor: color }]}>
          <Text style={[styles.dayText, !cell.inMonth && { opacity: 0.35 }, mark.tint && !filled && { color: mark.tint, fontWeight: "700" }, isToday && { fontWeight: "800" }, filled && { color: ink, fontWeight: "800" }]}>{cell.date}</Text>
          {mark.dot ? <View style={[styles.markDot, { backgroundColor: dotColor }]} /> : null}
        </View>
      </TouchableOpacity>;
    })}</View>
    {legend.length ? <View style={styles.legend}>{legend.map(item => <View key={item.label} style={styles.legendItem}>
      <View style={[styles.legendDot,
        item.kind === "fill" && { backgroundColor: color },
        item.kind === "dashed" && { borderWidth: 1.5, borderColor: color, borderStyle: "dashed" },
        item.kind === "ring" && { borderWidth: 1.5, borderColor: color },
        item.kind === "tint" && { backgroundColor: `${item.color}33` },
        item.kind === "dot" && { width: 6, height: 6, backgroundColor: color }]} />
      <Text style={styles.legendText}>{item.label}</Text>
    </View>)}</View> : null}
  </View>;
}

export const createStyles = colors => StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 18, padding: 18, borderRadius: 24, borderWidth: 1 },
  ring: { width: 104, height: 104, borderRadius: 52, borderWidth: 6, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, paddingHorizontal: 8 },
  ringSmall: { fontFamily, fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  ringValue: { fontFamily, fontSize: 36, fontWeight: "800", lineHeight: 40 },
  ringCaption: { fontFamily, fontSize: 11, color: colors.textMuted },
  heroLabel: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.8 },
  heroTitle: { fontFamily, fontSize: 24, fontWeight: "800", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19, fontWeight: "400" },
  card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  overline: { fontFamily, fontSize: 11, fontWeight: "600", letterSpacing: 1.3, color: colors.textMuted },
  monthTitle: { fontFamily, fontSize: 17, fontWeight: "700", color: colors.text },
  todayButton: { paddingHorizontal: 12, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", marginRight: 2 },
  todayText: { fontFamily, fontSize: 13, fontWeight: "700" },
  arrow: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  week: { flexDirection: "row" },
  weekDay: { flex: 1, textAlign: "center", fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted, paddingVertical: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, alignItems: "center", paddingVertical: 3 },
  dayDot: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  dayText: { fontFamily, fontSize: 14, color: colors.text },
  markDot: { position: "absolute", bottom: 5, width: 5, height: 5, borderRadius: 3 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 12, justifyContent: "center" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { fontFamily, fontSize: 12, color: colors.textMuted }
});
