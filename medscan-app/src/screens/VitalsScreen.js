import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Stop, Text as SvgText } from "react-native-svg";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import BottomTab from "../components/BottomTab";
import VitalRecordModal from "../components/VitalRecordModal";
import { getMonitoredPeople } from "../utils/monitoredPeople";
import { PERIODS, VITAL_TYPES, contextOf, formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";

const when = time => new Date(time).toLocaleString("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(".", "");

function ContextTag({ id }) {
  const { styles } = useAppTheme(createStyles);
  const context = contextOf(id);
  if (!context) return null;
  return <View style={[styles.tag, { backgroundColor: `${context.color}1F` }]}><MaterialCommunityIcons name={context.icon} size={12} color={context.color} /><Text style={[styles.tagText, { color: context.color }]}>{context.label}</Text></View>;
}

function TrendChart({ items, type, color }) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(320);
  const height = 170, left = 34, right = 12, top = 12, bottom = 28;
  const series = type.fields.map(field => field.key);
  const points = [...items].reverse();
  const values = points.flatMap(item => series.map(key => item.value[key]));
  const low = Math.min(...values), high = Math.max(...values), pad = low === high ? Math.max(1, low * 0.05) : (high - low) * 0.2;
  const min = low - pad, max = high + pad;
  const start = points[0]?.time, end = points.at(-1)?.time;
  const x = time => end === start ? left + (width - left - right) / 2 : left + (time - start) / (end - start) * (width - left - right);
  const y = value => top + (1 - (value - min) / (max - min)) * (height - top - bottom);
  const path = key => points.map((item, index) => `${index ? "L" : "M"}${x(item.time).toFixed(1)},${y(item.value[key]).toFixed(1)}`).join(" ");
  const shades = [color, `${color}99`];
  return <View onLayout={event => setWidth(Math.max(240, event.nativeEvent.layout.width))}>
    <Svg width={width} height={height} accessibilityLabel={`Gráfico de ${type.title} com ${points.length} medições`}>
      <Defs><SvgGradient id="area" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity="0.22" /><Stop offset="1" stopColor={color} stopOpacity="0" /></SvgGradient></Defs>
      {[0, 0.5, 1].map(r => { const v = min + (max - min) * (1 - r); const yy = top + r * (height - top - bottom); return <React.Fragment key={r}><Line x1={left} x2={width - right} y1={yy} y2={yy} stroke={colors.border} strokeDasharray="4 4" /><SvgText x={0} y={yy + 4} fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{Math.round(v)}</SvgText></React.Fragment>; })}
      {points.length > 1 && series.length === 1 ? <Path d={`${path(series[0])} L${x(end)},${height - bottom} L${x(start)},${height - bottom} Z`} fill="url(#area)" /> : null}
      {series.map((key, index) => <React.Fragment key={key}>
        {points.length > 1 ? <Path d={path(key)} stroke={shades[index]} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
        {points.map(item => <Circle key={`${key}${item.record._id}`} cx={x(item.time)} cy={y(item.value[key])} r={3.5} fill={colors.surface} stroke={shades[index]} strokeWidth={2} />)}
      </React.Fragment>)}
      {start ? <SvgText x={left} y={height - 8} fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{new Date(start).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</SvgText> : null}
      {end && end !== start ? <SvgText x={width - right} y={height - 8} textAnchor="end" fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{new Date(end).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</SvgText> : null}
    </Svg>
    {series.length > 1 ? <View style={{ flexDirection: "row", gap: 14, marginTop: 4 }}>{type.fields.map((field, index) => <View key={field.key} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: shades[index] }} /><Text style={{ fontFamily, fontSize: 12, color: colors.textMuted }}>{field.label}</Text></View>)}</View> : null}
  </View>;
}

export default function VitalsScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const { user, token } = useAuth();
  const personId = route.params?.personId || "self";
  const typeId = route.params?.type;
  const type = typeId ? vitalType(typeId) : null;
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [personName, setPersonName] = useState("");
  const [period, setPeriod] = useState(30);
  const [recording, setRecording] = useState(null);
  const [picker, setPicker] = useState(false);
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    Promise.all([api.get(`/monitoring/history?personId=${encodeURIComponent(personId)}`), api.get("/profile").catch(() => null)]).then(([history, profile]) => {
      if (!active) return;
      setRecords(Array.isArray(history.data.records) ? history.data.records : []);
      const people = getMonitoredPeople(profile?.data?.user || user, profile?.data?.profile?.relatives || []);
      const person = people.find(item => item.id === personId);
      setPersonName(personId === "self" ? "" : person?.name || "");
    }).catch(failure => active && setError(failure.response?.status === 401 ? "Entre na sua conta para ver e registrar suas medições." : "Não foi possível carregar as medições. Tente de novo.")).finally(() => active && setLoading(false));
    if (route.params?.record && active) { if (token) setRecording(vitalType(route.params.record) || null); navigation.setParams({ record: undefined }); }
    return () => { active = false; };
  }, [personId, revision, user, token, route.params?.record]));

  const latestByType = useMemo(() => Object.fromEntries(VITAL_TYPES.map(item => [item.id, vitalHistory(records, item)[0] || null])), [records]);
  const tint = item => isDark ? item.darkColor : item.color;

  function header(title, subtitle, onBack) {
    return <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} style={styles.back}><MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} /></TouchableOpacity>
      <View style={{ flex: 1, alignItems: "center" }}><Text style={styles.headerTitle}>{title}</Text>{subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}</View>
      <View style={styles.back} />
    </View>;
  }

  // Saving needs a signed-in account; send the person to login instead of a failing form.
  const startRecording = item => token ? setRecording(item) : navigation.navigate("Login", { returnToPrevious: true });
  const modal = <VitalRecordModal type={recording} visible={Boolean(recording)} personId={personId} personName={personName} onClose={() => setRecording(null)} onSaved={() => { setRecording(null); setRevision(value => value + 1); }} />;

  if (type) {
    const all = vitalHistory(records, type);
    const items = vitalHistory(records, type, period);
    const latest = all[0];
    const previous = all[1];
    const color = tint(type);
    const mainKey = type.fields[0].key;
    const change = latest && previous ? latest.value[mainKey] - previous.value[mainKey] : null;
    return <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      {header(type.title, personName || null, () => navigation.setParams({ type: undefined }))}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={[styles.iconBubble, { backgroundColor: `${color}22` }]}><MaterialCommunityIcons name={type.icon} size={22} color={color} /></View>
          {latest ? <>
            <Text style={styles.heroValue}>{formatVital(latest.value, type)} <Text style={styles.heroUnit}>{type.unit}</Text></Text>
            <Text style={styles.muted}>Última medição · {when(latest.time)}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <ContextTag id={latest.record.context} />
              {change ? <View style={[styles.tag, { backgroundColor: colors.primaryLight }]}><MaterialCommunityIcons name={change > 0 ? "arrow-up" : "arrow-down"} size={12} color={colors.primary} /><Text style={[styles.tagText, { color: colors.primary }]}>{Math.abs(Number(change.toFixed(1))).toString().replace(".", ",")} {type.fields[0].unit} vs. anterior</Text></View> : null}
            </View>
          </> : <Text style={styles.muted}>Nenhum registro ainda. Toque em “Registrar” para adicionar o primeiro.</Text>}
        </View>

        <View style={styles.panel}>
          <View style={styles.panelHead}><Text style={styles.panelTitle}>Evolução</Text>
            <View style={styles.periods}>{PERIODS.map(([label, days]) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: period === days }} onPress={() => setPeriod(days)} style={[styles.period, period === days && { backgroundColor: colors.primary }]}><Text style={[styles.periodText, period === days && { color: colors.surface }]}>{label}</Text></TouchableOpacity>)}</View>
          </View>
          {loading ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 40 }} /> : items.length ? <TrendChart items={items} type={type} color={color} /> : <Text style={[styles.muted, { paddingVertical: 32, textAlign: "center" }]}>Sem medições neste período.</Text>}
        </View>

        <Text style={styles.section}>HISTÓRICO</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.list}>
          {items.map((item, index) => <View key={String(item.record._id)} style={[styles.historyRow, index > 0 && styles.divider]}>
            <View style={[styles.iconBubble, { backgroundColor: `${contextOf(item.record.context)?.color || color}1F`, width: 40, height: 40 }]}><MaterialCommunityIcons name={contextOf(item.record.context)?.icon || type.icon} size={19} color={contextOf(item.record.context)?.color || color} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.rowValue}>{formatVital(item.value, type)} <Text style={styles.rowUnit}>{type.unit}</Text></Text>
              <Text style={styles.muted}>{when(item.time)}</Text>
              {item.record.note ? <Text style={styles.muted} numberOfLines={2}>{item.record.note}</Text> : null}
            </View>
            <ContextTag id={item.record.context} />
          </View>)}
          {!loading && !items.length ? <Text style={[styles.muted, { padding: 16 }]}>Nenhum registro neste período.</Text> : null}
        </View>
        <Text style={styles.footnote}>Valores informados por você, sem verificação de aparelho. Não substituem avaliação profissional.</Text>
      </ScrollView>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar ${type.title}`} onPress={() => startRecording(type)} style={styles.fab}><MaterialCommunityIcons name="plus" size={22} color={colors.surface} /><Text style={styles.fabText}>Registrar</Text></TouchableOpacity>
      <BottomTab navigation={navigation} active="Monitoring" />
      {modal}
    </SafeAreaView>;
  }

  return <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
    {header("Sinais vitais", personName || "Acompanhe sua evolução ao longo do tempo", () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))}
    <ScrollView contentContainerStyle={styles.content}>
      {!token ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} style={styles.login}><MaterialCommunityIcons name="account-lock-outline" size={22} color={colors.primary} /><Text style={styles.loginText}>Entre na sua conta para registrar medições</Text><MaterialCommunityIcons name="chevron-right" size={22} color={colors.primary} /></TouchableOpacity> : error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.list}>
        {VITAL_TYPES.map((item, index) => {
          const latest = latestByType[item.id];
          const color = tint(item);
          return <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => latest ? navigation.setParams({ type: item.id }) : startRecording(item)} style={[styles.typeRow, index > 0 && styles.divider]}>
            <View style={[styles.iconBubble, { backgroundColor: `${color}22` }]}><MaterialCommunityIcons name={item.icon} size={21} color={color} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.typeTitle}>{item.title}</Text>
              {loading ? <Text style={styles.muted}>Carregando…</Text> : latest ? <>
                <Text style={styles.rowValue}>{formatVital(latest.value, item)} <Text style={styles.rowUnit}>{item.unit}</Text></Text>
                <Text style={styles.muted}>{when(latest.time)}</Text>
              </> : <><Text style={styles.muted}>Sem registros</Text><Text style={[styles.cta, { color: colors.primary }]}>Tocar para registrar</Text></>}
            </View>
            {latest ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar ${item.title}`} onPress={() => startRecording(item)} style={[styles.addSmall, { backgroundColor: `${color}1F` }]}><MaterialCommunityIcons name="plus" size={18} color={color} /></TouchableOpacity> : null}
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
          </TouchableOpacity>;
        })}
      </View>
      <Text style={styles.footnote}>Os valores aparecem no resumo para consulta em PDF, junto com o contexto de cada medição.</Text>
    </ScrollView>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Registrar sinal vital" onPress={() => token ? setPicker(true) : navigation.navigate("Login", { returnToPrevious: true })} style={styles.fab}><MaterialCommunityIcons name="plus" size={22} color={colors.surface} /><Text style={styles.fabText}>Registrar</Text></TouchableOpacity>
    {picker ? <TouchableOpacity activeOpacity={1} onPress={() => setPicker(false)} style={styles.sheetBackdrop}>
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle}>O que você quer registrar?</Text>
        <View style={styles.sheetGrid}>{VITAL_TYPES.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => { setPicker(false); setRecording(item); }} style={styles.sheetItem}>
          <View style={[styles.iconBubble, { backgroundColor: `${tint(item)}22` }]}><MaterialCommunityIcons name={item.icon} size={22} color={tint(item)} /></View>
          <Text style={styles.sheetText} numberOfLines={2}>{item.short}</Text>
        </TouchableOpacity>)}</View>
      </View>
    </TouchableOpacity> : null}
    <BottomTab navigation={navigation} active="Monitoring" />
    {modal}
  </SafeAreaView>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 8, width: "100%", maxWidth: 720, alignSelf: "center" },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontFamily, fontSize: 18, fontWeight: "700", color: colors.text },
  headerSubtitle: { fontFamily, fontSize: 12, color: colors.textMuted, marginTop: 2, textAlign: "center" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 16, paddingBottom: 150, gap: 14 },
  list: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  typeRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 76 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  iconBubble: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  typeTitle: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  rowValue: { fontFamily, fontSize: 18, fontWeight: "800", color: colors.text },
  rowUnit: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  muted: { fontFamily, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  cta: { fontFamily, fontSize: 12, fontWeight: "700" },
  addSmall: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  hero: { alignItems: "center", gap: 8, paddingVertical: 8 },
  heroValue: { fontFamily, fontSize: 44, fontWeight: "800", color: colors.text, letterSpacing: -1 },
  heroUnit: { fontSize: 16, fontWeight: "600", color: colors.textMuted },
  panel: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  panelTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  periods: { flexDirection: "row", gap: 4, backgroundColor: colors.background, borderRadius: 12, padding: 3 },
  period: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9 },
  periodText: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted },
  section: { fontFamily, fontSize: 11, letterSpacing: 1.4, color: colors.textMuted, marginTop: 6 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  tagText: { fontFamily, fontSize: 11, fontWeight: "700" },
  footnote: { fontFamily, fontSize: 11, color: colors.textMuted, textAlign: "center", lineHeight: 16, paddingHorizontal: 12 },
  login: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.primaryLight },
  loginText: { flex: 1, fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },
  error: { fontFamily, fontSize: 13, color: colors.danger },
  fab: { position: "absolute", right: 18, bottom: 96, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 28, paddingHorizontal: 18, paddingVertical: 14, shadowColor: "#075E52", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  fabText: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.surface },
  sheetBackdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#0008", justifyContent: "flex-end", zIndex: 20 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 36, gap: 14, width: "100%", maxWidth: 720, alignSelf: "center" },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center" },
  sheetTitle: { fontFamily, fontSize: 17, fontWeight: "700", color: colors.text },
  sheetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  sheetItem: { width: "30%", flexGrow: 1, alignItems: "center", gap: 8, padding: 12, borderRadius: 16, backgroundColor: colors.background }
});
