import Columns from "../components/Columns";
import React, { useCallback, useMemo, useState } from "react";
import { CircleButton, HeroBackground, PALETTE, PageHeader, RoundIcon, SectionTitle, Sparkline, heroShadow, softShadow } from "../components/IosKit";
import { useDesktop, desktopPage, desktopWide, dialogBackdrop, dialogSheet } from "../utils/responsive";
import { sparkValues } from "../utils/homeOverview";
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
import { BMI_ICON, bmiColors } from "../components/BmiParts";
import { getMonitoredPeople } from "../utils/monitoredPeople";
import { PERIODS, VITAL_TYPES, contextOf, formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";

const when = time => new Date(time).toLocaleString("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(".", "");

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
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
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

  const tint = item => isDark ? item.darkColor : item.color;

  // Saving needs a signed-in account; send the person to login instead of a failing form.
  const startRecording = item => token ? setRecording(item) : navigation.navigate("Login", { returnToPrevious: true });
  const modal = <VitalRecordModal type={recording} visible={Boolean(recording)} personId={personId} personName={personName} onClose={() => setRecording(null)} onSaved={() => { setRecording(null); setRevision(value => value + 1); }} />;

  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Monitoring");
  const fab = (label, onPress) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.fab, { backgroundColor: isDark ? pal.deepC : pal.deepA }]}><MaterialCommunityIcons name="plus" size={20} color="#FFFFFF" /><Text style={styles.fabText}>Registrar</Text></TouchableOpacity>;

  const chooseVital = () => token ? setPicker(true) : navigation.navigate("Login", { returnToPrevious: true });
  // On a computer the button sits in the page header instead of floating.
  const register = (label, onPress) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.headerButton, { backgroundColor: isDark ? pal.deepC : pal.deepA }]}><MaterialCommunityIcons name="plus" size={20} color="#FFFFFF" /><Text style={styles.fabText}>Registrar</Text></TouchableOpacity>;

  if (type) {
    const all = vitalHistory(records, type);
    const items = vitalHistory(records, type, period);
    const latest = all[0];
    const previous = all[1];
    const color = tint(type);
    const mainKey = type.fields[0].key;
    const change = latest && previous ? latest.value[mainKey] - previous.value[mainKey] : null;
    const context = latest ? contextOf(latest.record.context) : null;
    return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={[styles.content, desktop && desktopWide]}>
        {desktop ? null : <View style={styles.topbar}><CircleButton icon="arrow-left" label="Voltar para sinais vitais" onPress={() => navigation.setParams({ type: undefined })} colors={colors} /></View>}
        <PageHeader eyebrow={personName || "Sinais vitais"} title={type.title} colors={colors} desktop={desktop} onBack={() => navigation.setParams({ type: undefined })} right={desktop ? register(`Registrar ${type.title}`, () => startRecording(type)) : null} />
        <Columns left={<>
        <View style={[styles.hero, heroShadow]}>
          <HeroBackground pal={pal} />
          <View style={styles.heroLabelRow}><View style={styles.glassIcon}><MaterialCommunityIcons name={type.icon} size={17} color="#FFFFFF" /></View><Text style={styles.heroLabel}>Última medição</Text></View>
          {loading ? <ActivityIndicator color="#FFFFFF" style={{ paddingVertical: 28 }} /> : latest ? <>
            <Text style={styles.heroValue}>{formatVital(latest.value, type)}<Text style={styles.heroUnit}> {type.unit}</Text></Text>
            <Text style={styles.heroWhen}>{when(latest.time)}</Text>
            <View style={styles.pills}>
              {change ? <View style={styles.glassPill}><MaterialCommunityIcons name={change > 0 ? "arrow-up" : "arrow-down"} size={13} color="#FFFFFF" /><Text style={styles.glassPillText}>{Math.abs(Number(change.toFixed(1))).toString().replace(".", ",")} {type.fields[0].unit} vs. anterior</Text></View> : null}
              {context ? <View style={styles.glassPill}><MaterialCommunityIcons name={context.icon} size={13} color="#FFFFFF" /><Text style={styles.glassPillText}>{context.label}</Text></View> : null}
            </View>
          </> : <Text style={styles.heroEmpty}>Nenhum registro ainda. Toque em Registrar para adicionar o primeiro.</Text>}
        </View>

        <View style={styles.card}>
          <View style={styles.panelHead}><Text style={styles.panelTitle}>Evolução</Text>
            <View style={styles.segment}>{PERIODS.map(([label, days]) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: period === days }} onPress={() => setPeriod(days)} style={[styles.segmentItem, period === days && styles.segmentOn]}><Text style={[styles.segmentText, period === days && styles.segmentTextOn]}>{label}</Text></TouchableOpacity>)}</View>
          </View>
          {loading ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 40 }} /> : items.length ? <TrendChart items={items} type={type} color={color} /> : <Text style={[styles.muted, { paddingVertical: 32, textAlign: "center" }]}>Sem medições neste período.</Text>}
        </View>

        </>} right={<>
        <SectionTitle title="Histórico" colors={colors} first={desktop} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.list}>
          {items.map((item, index) => { const itemContext = contextOf(item.record.context); return <View key={String(item.record._id)} style={styles.row}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <RoundIcon name={itemContext?.icon || type.icon} color={itemContext?.color || color} size={42} iconSize={19} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={styles.rowValue}>{formatVital(item.value, type)}<Text style={styles.rowUnit}> {type.unit}</Text></Text>
              <Text style={styles.muted}>{when(item.time)}{itemContext ? ` · ${itemContext.label}` : ""}</Text>
              {item.record.note ? <Text style={styles.muted} numberOfLines={2}>{item.record.note}</Text> : null}
            </View>
          </View>; })}
          {!loading && !items.length ? <Text style={[styles.muted, { padding: 16 }]}>Nenhum registro neste período.</Text> : null}
        </View>
        <Text style={styles.footnote}>Valores informados por você, sem verificação de aparelho. Não substituem avaliação profissional.</Text>
        </>} />
      </ScrollView>
      {desktop ? null : fab(`Registrar ${type.title}`, () => startRecording(type))}
      <BottomTab navigation={navigation} active="Monitoring" />
      {modal}
    </SafeAreaView>;
  }

  return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[styles.content, desktop && desktopWide]}>
      {desktop ? null : <View style={styles.topbar}><CircleButton icon="arrow-left" label="Voltar" onPress={back} colors={colors} /></View>}
      <PageHeader eyebrow={personName || "Acompanhe sua evolução"} title="Sinais vitais" colors={colors} desktop={desktop} onBack={back} right={desktop ? register("Registrar sinal vital", chooseVital) : null} />
      {!token ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} style={[styles.card, styles.login]}><RoundIcon name="account-lock-outline" color={colors.primary} size={42} iconSize={20} /><Text style={styles.loginText}>Entre na sua conta para registrar medições</Text><MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} /></TouchableOpacity> : error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={[styles.grid, desktop && styles.gridDesktop]}>
        {VITAL_TYPES.map(item => {
          const history = vitalHistory(records, item);
          const latest = history[0];
          const color = tint(item);
          return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}: ${latest ? `${formatVital(latest.value, item)} ${item.unit}` : "sem registros"}`} onPress={() => latest ? navigation.setParams({ type: item.id }) : startRecording(item)} style={[styles.card, styles.tile, desktop ? styles.tileDesktop : { width: "48.3%" }]}>
            <View style={styles.tileHead}><RoundIcon name={item.icon} color={color} size={32} iconSize={17} /><Text style={styles.tileLabel} numberOfLines={1}>{item.short}</Text>
              {latest ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar ${item.title}`} onPress={() => startRecording(item)} hitSlop={8} style={[styles.addSmall, { backgroundColor: `${color}1F` }]}><MaterialCommunityIcons name="plus" size={16} color={color} /></TouchableOpacity> : null}
            </View>
            {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: "auto" }} /> : latest ? <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{formatVital(latest.value, item)}<Text style={styles.tileUnit}> {item.unit}</Text></Text> : <Text style={[styles.tileValue, { color: colors.textMuted }]}>—</Text>}
            {history.length > 1 ? <Sparkline values={sparkValues(history, item.fields[0].key)} color={color} height={26} /> : null}
            <Text style={styles.tileSub} numberOfLines={1}>{latest ? when(latest.time) : "Toque para registrar"}</Text>
          </TouchableOpacity>;
        })}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="IMC, na faixa certa para a idade" onPress={() => navigation.navigate("Bmi", { personId })} style={[styles.card, styles.tile, desktop ? styles.tileDesktop : { width: "48.3%" }]}>
          <View style={styles.tileHead}><RoundIcon name={BMI_ICON} color={bmiColors(isDark).tint} size={32} iconSize={17} /><Text style={styles.tileLabel} numberOfLines={1}>IMC</Text><MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} /></View>
          <Text style={[styles.tileText, { marginTop: "auto" }]}>Peso e altura na faixa certa para a idade</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.footnote}>Os valores aparecem no resumo para consulta em PDF, junto com o contexto de cada medição.</Text>
    </ScrollView>
    {desktop ? null : fab("Registrar sinal vital", chooseVital)}
    {picker ? <TouchableOpacity activeOpacity={1} onPress={() => setPicker(false)} style={[styles.sheetBackdrop, desktop && dialogBackdrop]}>
      <View style={[styles.sheet, desktop && dialogSheet]}>
        {desktop ? null : <View style={styles.grabber} />}
        <Text style={styles.sheetTitle}>O que você quer registrar?</Text>
        <View style={styles.sheetGrid}>{VITAL_TYPES.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => { setPicker(false); setRecording(item); }} style={styles.sheetItem}>
          <RoundIcon name={item.icon} color={tint(item)} size={54} iconSize={24} />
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
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 170, gap: 12 },
  headerButton: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: 18, borderRadius: 999 },
  gridDesktop: { gap: 16, justifyContent: "flex-start" },
  tileDesktop: { flexGrow: 1, flexBasis: "22%", minHeight: 178, padding: 18 },
  topbar: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...softShadow },
  list: { backgroundColor: colors.surface, borderRadius: 22, overflow: "hidden", ...softShadow },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 66 },
  divider: { position: "absolute", top: 0, left: 70, right: 0, height: 1, backgroundColor: colors.border },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  tile: { minHeight: 156, padding: 15 },
  tileHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  tileLabel: { flex: 1, fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  tileValue: { fontFamily, fontSize: 27, fontWeight: "600", letterSpacing: -0.8, color: colors.text, marginTop: "auto", paddingTop: 14 },
  tileUnit: { fontSize: 12.5, fontWeight: "500", letterSpacing: 0, color: colors.textMuted },
  tileText: { fontFamily, fontSize: 14, lineHeight: 19, fontWeight: "600", color: colors.text },
  tileSub: { fontFamily, fontSize: 12, color: colors.textMuted, marginTop: 6 },
  addSmall: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rowValue: { fontFamily, fontSize: 17, fontWeight: "600", color: colors.text },
  rowUnit: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  muted: { fontFamily, fontSize: 12.5, color: colors.textMuted, lineHeight: 17 },
  hero: { borderRadius: 28, padding: 20, overflow: "hidden", gap: 4 },
  heroLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  glassIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.13)", alignItems: "center", justifyContent: "center" },
  heroLabel: { fontFamily, fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.75)" },
  heroValue: { fontFamily, fontSize: 46, fontWeight: "600", letterSpacing: -1.5, color: "#FFFFFF", marginTop: 10, lineHeight: 50 },
  heroUnit: { fontSize: 15, fontWeight: "500", letterSpacing: 0, color: "rgba(255,255,255,0.7)" },
  heroWhen: { fontFamily, fontSize: 13, color: "rgba(255,255,255,0.72)" },
  heroEmpty: { fontFamily, fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.85)", marginTop: 12 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  glassPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)" },
  glassPillText: { fontFamily, fontSize: 12.5, fontWeight: "600", color: "#FFFFFF" },
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 },
  panelTitle: { fontFamily, fontSize: 16, fontWeight: "600", color: colors.text },
  segment: { flexDirection: "row", backgroundColor: colors.background, borderRadius: 10, padding: 2, borderWidth: 1, borderColor: colors.border },
  segmentItem: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  segmentOn: { backgroundColor: colors.surface, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 4, elevation: 1 },
  segmentText: { fontFamily, fontSize: 12, fontWeight: "600", color: colors.textMuted },
  segmentTextOn: { color: colors.text },
  footnote: { fontFamily, fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 17, paddingHorizontal: 12, marginTop: 4 },
  login: { flexDirection: "row", alignItems: "center", gap: 12 },
  loginText: { flex: 1, fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  error: { fontFamily, fontSize: 13, color: colors.danger },
  fab: { position: "absolute", right: 20, bottom: 98, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, paddingHorizontal: 18, height: 48, shadowColor: "#0A2722", shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  fabText: { fontFamily, fontSize: 15, fontWeight: "600", color: "#FFFFFF" },
  sheetBackdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,35,30,0.45)", justifyContent: "flex-end", zIndex: 20 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 14, width: "100%", maxWidth: 560, alignSelf: "center" },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center" },
  sheetTitle: { fontFamily, fontSize: 19, fontWeight: "700", color: colors.text },
  sheetGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  sheetItem: { width: "25%", alignItems: "center", gap: 8, paddingVertical: 8 },
  sheetText: { fontFamily, fontSize: 12.5, fontWeight: "500", color: colors.text, textAlign: "center" }
});
