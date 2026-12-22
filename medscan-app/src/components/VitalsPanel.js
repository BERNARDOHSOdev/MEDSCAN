// "Suas medições" on Início and "Últimas medições" on Prontuário. Two looks the
// person switches between in "Editar": strong (green, three blocks) and focus
// (mint, one big measurement with its chart; the others are a tap away).
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, LinearGradient as SvgLinear, Path, Stop } from "react-native-svg";
import { GlowBackground } from "./IosKit";
import { fontFamily } from "../constants/theme";
import { useDesktop } from "../utils/responsive";
import { formatVital } from "../utils/vitalTypes";
import { measuredAgo, sparkPoints, sparkValues, vitalChange } from "../utils/homeOverview";

const DARK = "#05261E";
const LIGHT_MINT = "#A8F2DB";
// Short enough for a third of a narrow phone.
const LABELS = { heartRate: "Pulso", temperature: "Temp." };
const vitalLabel = type => LABELS[type.id] || type.short;

function TrendArea({ values, color, height, strokeWidth = 2.2 }) {
  const [width, setWidth] = useState(0);
  const id = React.useId().replace(/:/g, "");
  const margin = 4;
  // The line goes from edge to edge; only the top and bottom keep the margin.
  const points = sparkPoints(values, width ? width + margin * 2 : 0, height, margin).map(point => `${(point.x - margin).toFixed(1)},${point.y}`);
  const line = `M${points.join("L")}`;
  return <View style={{ height }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {points.length ? <Svg width={width} height={height}>
      <Defs><SvgLinear id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity="0.36" /><Stop offset="1" stopColor={color} stopOpacity="0.03" /></SvgLinear></Defs>
      <Path d={`${line}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
      <Path d={line} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
    </Svg> : null}
  </View>;
}

function Head({ title, action, onAction, color, chipColor, chipInk }) {
  return <View style={styles.head}>
    <Text style={[styles.title, { color }]}>{title}</Text>
    {onAction ? <TouchableOpacity accessibilityRole="button" onPress={onAction} hitSlop={6} style={[styles.chip, { backgroundColor: chipColor }]}>
      <Text style={[styles.chipText, { color: chipInk }]}>{action}</Text><MaterialCommunityIcons name="chevron-right" size={16} color={chipInk} />
    </TouchableOpacity> : null}
  </View>;
}

const spoken = ({ type, history: [latest] }) => latest ? `${vitalLabel(type)}: ${formatVital(latest.value, type)} ${type.unit}, ${measuredAgo(latest.time)}` : `${vitalLabel(type)}: sem registro. Registrar`;

function StrongPanel({ items, onOpen, fill, ...head }) {
  const desktop = useDesktop();
  const { width } = useWindowDimensions();
  // Long values such as 160/100 shrink instead of being cut on narrow phones.
  const room = desktop ? 100 : (Math.min(width, 600) - 82) / 3 - 18;
  const valueSize = text => Math.max(14, Math.min(23, Math.floor(room / (text.length * 0.55))));
  return <View style={[styles.card, styles.strongShadow, fill && styles.fill]}>
    <View style={styles.clip}><GlowBackground from="#0B7A62" to="#075746" glow="#0E8C70" stop={0.7} /></View>
    <Head {...head} color="#FFFFFF" chipColor="#FFFFFF" chipInk="#075746" />
    <View style={[styles.blocks, fill && styles.fill]}>
      {items.map(item => {
        const { type, history } = item, latest = history[0];
        const value = latest ? formatVital(latest.value, type) : "—";
        return <TouchableOpacity key={type.id} accessibilityRole="button" accessibilityLabel={spoken(item)} onPress={() => onOpen(type, latest)} style={styles.block}>
          <MaterialCommunityIcons name={type.icon} size={19} color={LIGHT_MINT} />
          <Text style={styles.blockLabel} numberOfLines={1}>{vitalLabel(type)}</Text>
          <Text style={[styles.blockValue, { fontSize: valueSize(value) }]} numberOfLines={1}>{value}</Text>
          <Text style={latest ? styles.blockUnit : styles.blockAction} numberOfLines={1}>{latest ? type.unit : "Registrar"}</Text>
          <View style={styles.blockChart}><TrendArea values={sparkValues(history, type.fields[0].key)} color={LIGHT_MINT} height={30} /></View>
        </TouchableOpacity>;
      })}
    </View>
  </View>;
}

function FocusPanel({ items, onOpen, fill, ...head }) {
  const [picked, setPicked] = useState(null);
  const current = items.find(item => item.type.id === picked) || items.find(item => item.history.length) || items[0];
  const { type, history } = current, latest = history[0];
  const values = sparkValues(history, type.fields[0].key);
  const change = vitalChange(history, type);
  return <View style={[styles.card, styles.focusShadow, { paddingBottom: 12 }, fill && styles.fill]}>
    <LinearGradient colors={["#7BE3C4", "#35B995"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={styles.clip} />
    <Head {...head} color={DARK} chipColor={DARK} chipInk="#FFFFFF" />
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={spoken(current)} onPress={() => onOpen(type, latest)} style={fill && styles.fill}>
      <Text style={styles.focusLabel} numberOfLines={1}>{type.title}{latest ? <Text style={styles.focusWhen}>{` · ${measuredAgo(latest.time)}`}</Text> : null}</Text>
      <View style={styles.focusRow}>
        <Text style={styles.focusValue} numberOfLines={1}>{latest ? formatVital(latest.value, type) : "—"}{latest ? <Text style={styles.focusUnit}>{` ${type.unit}`}</Text> : null}</Text>
        {change ? <View style={styles.change}><Text style={styles.changeText}>{change}</Text></View> : null}
      </View>
      <View style={[styles.focusChart, fill && { marginTop: "auto" }]}>
        {values.length > 1 ? <TrendArea values={values} color={DARK} height={74} strokeWidth={2.5} />
          : <Text style={[styles.focusEmpty, !latest && { textDecorationLine: "underline" }]}>{latest ? "O gráfico aparece a partir da 2ª medição" : "Registrar a primeira medição"}</Text>}
      </View>
    </TouchableOpacity>
    {items.length > 1 ? <View style={styles.tabs}>
      {items.map(item => {
        const on = item === current, first = item.history[0];
        return <TouchableOpacity key={item.type.id} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} accessibilityLabel={`Mostrar ${item.type.title}`} onPress={() => setPicked(item.type.id)} style={[styles.tab, on && { backgroundColor: DARK }]}>
          <Text style={[styles.tabLabel, on && { color: "#FFFFFF" }]} numberOfLines={1}>{vitalLabel(item.type)}</Text>
          <Text style={[styles.tabValue, on && { color: "#FFFFFF" }]} numberOfLines={1}>{first ? formatVital(first.value, item.type) : "—"}</Text>
        </TouchableOpacity>;
      })}
    </View> : null}
  </View>;
}

// items: [{ type, history }], newest record first. onOpen(type, latest).
export default function VitalsPanel({ look, ...props }) {
  return look === "focus" ? <FocusPanel {...props} /> : <StrongPanel {...props} />;
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  card: { borderRadius: 26, padding: 16 },
  clip: { ...StyleSheet.absoluteFillObject, borderRadius: 26, overflow: "hidden" },
  strongShadow: { shadowColor: "#075746", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.26, shadowRadius: 26, elevation: 4 },
  focusShadow: { shadowColor: "#269678", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.24, shadowRadius: 26, elevation: 4 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 34 },
  title: { fontFamily, fontSize: 16, fontWeight: "600" },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 12, paddingRight: 7, height: 34, borderRadius: 999 },
  chipText: { fontFamily, fontSize: 13, fontWeight: "600" },
  blocks: { flexDirection: "row", gap: 8, marginTop: 14 },
  block: { flex: 1, minWidth: 0, backgroundColor: "rgba(0,40,30,0.26)", borderRadius: 18, paddingHorizontal: 9, paddingTop: 12, paddingBottom: 10 },
  blockLabel: { fontFamily, fontSize: 12.5, letterSpacing: -0.2, fontWeight: "500", color: "#D9F5EC", marginTop: 8 },
  blockValue: { fontFamily, fontWeight: "700", letterSpacing: -0.8, lineHeight: 28, color: "#FFFFFF" },
  blockUnit: { fontFamily, fontSize: 12.5, lineHeight: 18, color: "#D9F5EC" },
  blockAction: { fontFamily, fontSize: 12.5, lineHeight: 18, fontWeight: "600", color: "#FFFFFF", textDecorationLine: "underline" },
  blockChart: { marginTop: "auto", paddingTop: 8 },
  focusLabel: { fontFamily, fontSize: 14, fontWeight: "600", color: DARK, marginTop: 10 },
  focusWhen: { fontWeight: "500" },
  focusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  focusValue: { fontFamily, flexShrink: 1, fontSize: 46, lineHeight: 54, fontWeight: "700", letterSpacing: -2, color: DARK },
  focusUnit: { fontSize: 15, lineHeight: 18, fontWeight: "600", letterSpacing: 0 },
  change: { backgroundColor: "rgba(255,255,255,0.42)", borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  changeText: { fontFamily, fontSize: 13, fontWeight: "600", color: DARK },
  focusChart: { marginTop: 8, marginHorizontal: -16, height: 74, justifyContent: "center" },
  focusEmpty: { fontFamily, fontSize: 14, fontWeight: "600", color: DARK, textAlign: "center", paddingHorizontal: 16 },
  tabs: { flexDirection: "row", gap: 5, marginTop: 10, padding: 5, borderRadius: 20, backgroundColor: "rgba(5,38,30,0.12)" },
  tab: { flex: 1, minWidth: 0, minHeight: 54, borderRadius: 16, paddingHorizontal: 9, justifyContent: "center" },
  tabLabel: { fontFamily, fontSize: 12.5, letterSpacing: -0.2, fontWeight: "500", color: DARK },
  tabValue: { fontFamily, fontSize: 17, fontWeight: "700", letterSpacing: -0.4, color: DARK }
});
