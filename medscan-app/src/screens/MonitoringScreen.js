// Monitorar: the main measurement in a dark hero card with its chart, every
// vital sign as a tile with a sparkline, alerts, the people you follow and
// devices. Only real records are shown; empty tiles invite a first entry.
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle, Defs, LinearGradient as SvgLinear, Path, Polyline, Stop } from "react-native-svg";
import BottomTab from "../components/BottomTab";
import { CircleButton, HeroBackground, PALETTE, PageHeader, RoundIcon, SectionTitle, Sparkline, heroShadow, softShadow } from "../components/IosKit";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop, desktopPage } from "../utils/responsive";
import { findMonitoredPerson } from "../utils/monitoredPeople";
import { VITAL_TYPES, formatVital, recordValue, vitalHistory } from "../utils/vitalTypes";
import { initials, measuredAgo, sparkValues } from "../utils/homeOverview";
import { areaPath, changeLabel, chartPoints, chartScale } from "../utils/vitalChart";
import useMonitoringData from "../utils/useMonitoringData";

const RANGES = [[7, "7d"], [30, "30d"], [90, "90d"]];
const DEVICE_ICONS = { wearable: "watch-variant", oximeter: "pulse", glucose: "water", "blood-pressure": "heart-pulse", pressure: "heart-pulse" };
const hour = time => new Date(time).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function BigChart({ series, colors: lineColors }) {
  const [width, setWidth] = useState(0);
  const height = 120;
  const scale = chartScale(series);
  const lines = series.map(values => chartPoints(values, width, height, scale));
  const main = lines[0] || [];
  const id = React.useId().replace(/:/g, "");
  return <View style={{ height, marginTop: 14 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {main.length ? <Svg width={width} height={height}>
      <Defs><SvgLinear id={`a${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7FE3C6" stopOpacity="0.42" /><Stop offset="1" stopColor="#7FE3C6" stopOpacity="0" /></SvgLinear></Defs>
      {[0.25, 0.5, 0.75].map(level => <Path key={level} d={`M0 ${height * level} H${width}`} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />)}
      <Path d={areaPath(main, height)} fill={`url(#a${id})`} />
      {lines.slice(1).map((points, index) => points.length ? <Polyline key={index} points={points.map(point => `${point.x},${point.y}`).join(" ")} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" /> : null)}
      <Polyline points={main.map(point => `${point.x},${point.y}`).join(" ")} fill="none" stroke={lineColors[0]} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={main[main.length - 1].x - 4} cy={main[main.length - 1].y} r={10} fill="#FFFFFF" opacity={0.2} />
      <Circle cx={main[main.length - 1].x - 4} cy={main[main.length - 1].y} r={5} fill="#FFFFFF" />
    </Svg> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Text style={{ fontFamily, fontSize: 13, color: "rgba(255,255,255,0.7)", textAlign: "center" }}>Registre mais uma medição para ver o gráfico.</Text></View>}
  </View>;
}

export default function MonitoringScreen({ navigation }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
  const { width } = useWindowDimensions();
  const wide = desktop && width >= 1360;
  const { user, token } = useAuth();
  const { monitoring, devices, devicesError, people, selectedPersonId, showPeopleMenu, setShowPeopleMenu, selectPerson } = useMonitoringData(user);
  const [records, setRecords] = useState(null);
  const [range, setRange] = useState(30);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token) { setRecords([]); return () => { active = false; }; }
    api.get(`/monitoring/history?personId=${encodeURIComponent(selectedPersonId)}`)
      .then(response => active && setRecords(Array.isArray(response.data?.records) ? response.data.records : []))
      .catch(() => active && setRecords([]));
    return () => { active = false; };
  }, [selectedPersonId, token]));

  const selectedPerson = findMonitoredPerson(selectedPersonId, people);
  const latest = monitoring.vitals || {};
  const alerts = monitoring.alerts || [];
  const histories = useMemo(() => Object.fromEntries(VITAL_TYPES.map(type => [type.id, vitalHistory(records || [], type)])), [records]);
  const tiles = VITAL_TYPES.map(type => {
    const history = histories[type.id];
    const value = history[0]?.value || recordValue(latest, type);
    return { type, history, value, time: history[0]?.time };
  });
  const heroType = VITAL_TYPES.find(type => type.id === "bloodPressure" && histories[type.id].length) || VITAL_TYPES.find(type => histories[type.id].length) || VITAL_TYPES[0];
  const heroHistory = histories[heroType.id];
  const heroRange = vitalHistory(records || [], heroType, range);
  const series = heroType.fields.map(field => heroRange.map(item => item.value[field.key]).filter(Number.isFinite).reverse());
  const heroValue = heroHistory[0]?.value || recordValue(latest, heroType);
  const heroChange = changeLabel(heroHistory, heroType.fields[0].key, heroType.unit);
  const isSelf = selectedPersonId === "self";
  const personLabel = isSelf ? "Você" : String(selectedPerson.name || "").split(" ")[0];
  const openVital = type => navigation.navigate("Vitals", { personId: selectedPersonId, type: type.id });

  const hero = <View style={[styles.hero, heroShadow]}>
    <HeroBackground pal={pal} />
    <View style={styles.heroTop}>
      <View style={styles.heroLabelRow}><MaterialCommunityIcons name={heroType.icon} size={15} color="rgba(255,255,255,0.75)" /><Text style={styles.heroLabel}>{heroType.title}</Text></View>
      {heroHistory.length ? <View style={styles.range}>{RANGES.map(([days, label]) => <TouchableOpacity key={days} accessibilityRole="button" accessibilityState={{ selected: range === days }} accessibilityLabel={`Últimos ${days} dias`} onPress={() => setRange(days)} style={[styles.rangeItem, range === days && styles.rangeOn]}><Text style={[styles.rangeText, range === days && styles.rangeTextOn]}>{label}</Text></TouchableOpacity>)}</View> : null}
    </View>
    {records === null && token ? <ActivityIndicator color="#FFFFFF" style={{ paddingVertical: 40 }} /> : heroValue ? <>
      <Text style={styles.big}>{formatVital(heroValue, heroType)}<Text style={styles.bigUnit}> {heroType.unit}</Text></Text>
      {heroHistory[0] ? <View style={styles.delta}><Text style={styles.deltaText}>{[heroChange, `${measuredAgo(heroHistory[0].time)} ${hour(heroHistory[0].time)}`].filter(Boolean).join(" · ")}</Text></View> : null}
      <BigChart series={series} colors={["#9FF0D6"]} />
    </> : <>
      <Text style={styles.heroEmptyTitle}>{token ? "Nenhuma medição ainda" : "Entre para ver suas medições"}</Text>
      <Text style={styles.heroEmptyText}>{token ? "Registre pressão, pulso, peso e outros sinais. O gráfico aparece aqui." : "Seus sinais vitais ficam salvos na sua conta."}</Text>
    </>}
    <View style={styles.heroActions}>
      <TouchableOpacity accessibilityRole="button" onPress={() => token ? navigation.navigate("Vitals", { personId: selectedPersonId, type: heroType.id }) : navigation.navigate("Login", { returnToPrevious: true })} style={styles.pillWhite}><MaterialCommunityIcons name={token ? "plus" : "login"} size={17} color="#0A2722" /><Text style={styles.pillWhiteText}>{token ? "Registrar medição" : "Entrar"}</Text></TouchableOpacity>
      {heroHistory.length ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Care", { section: "chart", personId: selectedPersonId, revision: Date.now() })} style={styles.pillGlass}><Text style={styles.pillGlassText}>Histórico</Text></TouchableOpacity> : null}
    </View>
  </View>;

  const vitalGrid = <View style={styles.grid}>{tiles.filter(tile => tile.type.id !== heroType.id).map(({ type, history, value, time }) => {
    const color = isDark ? type.darkColor : type.color;
    return <TouchableOpacity key={type.id} accessibilityRole="button" accessibilityLabel={`${type.title}: ${value ? `${formatVital(value, type)} ${type.unit}` : "sem registro"}`} onPress={() => openVital(type)} style={[styles.card, styles.tile, { width: desktop && !wide ? "31.6%" : "48.3%" }]}>
      <View style={styles.tileHead}><RoundIcon name={type.icon} color={color} size={32} iconSize={17} /><Text style={styles.tileLabel} numberOfLines={1}>{type.short}</Text></View>
      {value ? <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{formatVital(value, type)}<Text style={styles.tileUnit}> {type.unit}</Text></Text> : <Text style={[styles.tileValue, { color: colors.textMuted }]}>—</Text>}
      {history.length > 1 ? <Sparkline values={sparkValues(history, type.fields[0].key)} color={color} height={26} /> : null}
      <Text style={styles.tileSub} numberOfLines={1}>{time ? `${measuredAgo(time)}, ${hour(time)}` : "Toque para registrar"}</Text>
    </TouchableOpacity>;
  })}</View>;

  const alertsBlock = <>
    <SectionTitle title="Alertas e lembretes" colors={colors} first={wide} />
    <View style={styles.list}>
      {!alerts.length ? <View style={styles.item}><RoundIcon name="bell-check-outline" color={colors.primary} size={42} iconSize={20} /><View style={{ flex: 1 }}><Text style={styles.itemTitle}>Nenhum alerta agora</Text><Text style={styles.itemSub}>Seus alertas e lembretes aparecem aqui.</Text></View></View> : null}
      {alerts.map((alert, index) => { const warn = alert.level === "Atencao" || alert.level === "Atenção"; return <View key={`${alert.title}-${index}`} style={styles.item}>
        {index > 0 ? <View style={styles.divider} /> : null}
        <RoundIcon name={warn ? "alert-outline" : "pill"} color={warn ? colors.alertText : colors.primary} size={42} iconSize={20} />
        <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.itemTitle}>{alert.title}</Text>{alert.description ? <Text style={styles.itemSub}>{alert.description}</Text> : null}</View>
      </View>; })}
    </View>
  </>;

  const peopleBlock = <>
    <SectionTitle title="Pessoas" colors={colors} />
    <View style={[styles.card, styles.people]}>
      {people.map(person => { const current = person.id === selectedPersonId; return <TouchableOpacity key={person.id} accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={`Ver medições de ${person.id === "self" ? "você" : person.name}`} onPress={() => selectPerson(person.id)} style={styles.person}>
        <View style={[styles.ring, current && styles.ringOn]}><View style={[styles.avatarBig, { backgroundColor: current ? pal.deepA : colors.background }]}><Text style={[styles.avatarBigText, current && { color: "#BDF3E2" }]}>{initials(person.id === "self" ? user?.name || "Você" : person.name)}</Text></View></View>
        <Text style={styles.personName} numberOfLines={1}>{person.id === "self" ? "Você" : String(person.name).split(" ")[0]}</Text>
      </TouchableOpacity>; })}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Adicionar familiar" onPress={() => navigation.navigate("Profile", { openFamilyForm: true })} style={styles.person}>
        <View style={styles.ring}><View style={[styles.avatarBig, styles.addAvatar]}><MaterialCommunityIcons name="plus" size={24} color={colors.textMuted} /></View></View>
        <Text style={styles.personName}>Adicionar</Text>
      </TouchableOpacity>
    </View>
  </>;

  const devicesBlock = <>
    <SectionTitle title="Dispositivos" colors={colors} />
    {devices.length ? <View style={styles.list}>{devices.map((device, index) => <View key={device._id || device.name} style={styles.item}>
      {index > 0 ? <View style={styles.divider} /> : null}
      <RoundIcon name={DEVICE_ICONS[device.type] || "devices"} color={colors.primary} size={42} iconSize={20} />
      <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.itemTitle} numberOfLines={1}>{device.name}</Text><Text style={styles.itemSub}>Conexão não verificada</Text></View>
    </View>)}</View> : <View style={[styles.card, styles.device]}>
      <View style={[styles.watch, { backgroundColor: pal.recA }]}><MaterialCommunityIcons name="watch-variant" size={30} color="#C8F5E6" /></View>
      <View style={{ flex: 1 }}><Text style={styles.itemTitle}>Nenhum dispositivo</Text><Text style={styles.itemSub}>{devicesError || "A conexão com relógio e aparelhos chega em breve. Por enquanto, registre à mão."}</Text></View>
    </View>}
    {devices.length ? <Text style={styles.note}>A conexão e a bateria destes dispositivos não são verificadas pelo aplicativo.</Text> : null}
  </>;

  const main = <>
    {hero}
    <SectionTitle title="Seus sinais" action={token ? "Registrar" : null} onAction={() => navigation.navigate("Vitals", { personId: selectedPersonId })} colors={colors} />
    {vitalGrid}
  </>;
  const side = <>{alertsBlock}{peopleBlock}{devicesBlock}</>;

  return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[styles.content, desktop && styles.contentDesktop, wide && styles.contentWide]} showsVerticalScrollIndicator={false}>
      <PageHeader eyebrow="Sinais vitais e alertas" title="Monitorar" colors={colors} desktop={desktop} right={people.length > 1 ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Trocar pessoa monitorada" accessibilityState={{ expanded: showPeopleMenu }} onPress={() => setShowPeopleMenu(current => !current)} style={styles.who}>
        <View style={styles.whoRing}><View style={styles.whoInner}><Text style={styles.whoInitials}>{initials(isSelf ? user?.name || "Você" : selectedPerson.name)}</Text></View></View>
        <Text style={styles.whoName} numberOfLines={1}>{personLabel}</Text>
        <MaterialCommunityIcons name={showPeopleMenu ? "chevron-up" : "chevron-down"} size={18} color={colors.text} />
      </TouchableOpacity> : <CircleButton icon="bell-outline" label="Notificações" onPress={() => navigation.navigate("Notifications")} colors={colors} />} />
      {showPeopleMenu ? <View style={styles.list}>{people.map((person, index) => { const current = person.id === selectedPersonId; return <TouchableOpacity key={person.id} accessibilityRole="button" onPress={() => selectPerson(person.id)} style={styles.item}>
        {index > 0 ? <View style={styles.divider} /> : null}
        <View style={[styles.avatarSmall, current && { backgroundColor: pal.deepA }]}><Text style={[styles.avatarSmallText, current && { color: "#BDF3E2" }]}>{initials(person.id === "self" ? user?.name || "Você" : person.name)}</Text></View>
        <View style={{ flex: 1 }}><Text style={styles.itemTitle}>{person.id === "self" ? "Você" : person.name}</Text><Text style={styles.itemSub}>{person.age != null ? `${person.age} anos · ` : ""}{person.relation}</Text></View>
        {current ? <MaterialCommunityIcons name="check" size={20} color={colors.primary} /> : null}
      </TouchableOpacity>; })}</View> : null}
      {wide ? <View style={styles.columns}>
        <View style={[styles.column, { flex: 3 }]}>{main}</View>
        <View style={[styles.column, { flex: 2 }]}>{side}</View>
      </View> : <>{main}{side}</>}
    </ScrollView>
    <BottomTab navigation={navigation} active="Monitoring" />
  </SafeAreaView>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124, gap: 12 },
  contentDesktop: { maxWidth: 780, paddingTop: 34, paddingHorizontal: 32, paddingBottom: 48 },
  contentWide: { maxWidth: 1160 },
  columns: { flexDirection: "row", gap: 22, alignItems: "flex-start" },
  column: { gap: 12, minWidth: 0 },

  who: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingLeft: 5, paddingRight: 12, borderRadius: 999, backgroundColor: colors.surface, maxWidth: 170, ...softShadow },
  whoRing: { width: 34, height: 34, borderRadius: 17, padding: 2, backgroundColor: "#2FA88C" },
  whoInner: { flex: 1, borderRadius: 15, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  whoInitials: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.primary },
  whoName: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text, flexShrink: 1 },

  hero: { borderRadius: 28, padding: 20, overflow: "hidden" },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  heroLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  heroLabel: { fontFamily, fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.75)", flexShrink: 1 },
  range: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 999, padding: 3 },
  rangeItem: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
  rangeOn: { backgroundColor: "#FFFFFF" },
  rangeText: { fontFamily, fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.75)" },
  rangeTextOn: { color: "#0A2722" },
  big: { fontFamily, fontSize: 46, fontWeight: "600", letterSpacing: -1.5, color: "#FFFFFF", marginTop: 12, lineHeight: 50 },
  bigUnit: { fontSize: 15, fontWeight: "500", letterSpacing: 0, color: "rgba(255,255,255,0.7)" },
  delta: { alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)", marginTop: 10 },
  deltaText: { fontFamily, fontSize: 12.5, fontWeight: "600", color: "#FFFFFF" },
  heroEmptyTitle: { fontFamily, fontSize: 22, fontWeight: "600", letterSpacing: -0.4, color: "#FFFFFF", marginTop: 14 },
  heroEmptyText: { fontFamily, fontSize: 13.5, lineHeight: 19, color: "rgba(255,255,255,0.75)", marginTop: 6, maxWidth: 360 },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 },
  pillWhite: { flexDirection: "row", alignItems: "center", gap: 7, height: 42, paddingHorizontal: 17, borderRadius: 999, backgroundColor: "#FFFFFF" },
  pillWhiteText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#0A2722" },
  pillGlass: { flexDirection: "row", alignItems: "center", height: 42, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)" },
  pillGlassText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#FFFFFF" },

  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...softShadow },
  tile: { minHeight: 150, padding: 15 },
  tileHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  tileLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text, flexShrink: 1 },
  tileValue: { fontFamily, fontSize: 27, fontWeight: "600", letterSpacing: -0.8, color: colors.text, marginTop: "auto", paddingTop: 14 },
  tileUnit: { fontSize: 12.5, fontWeight: "500", letterSpacing: 0, color: colors.textMuted },
  tileSub: { fontFamily, fontSize: 12.5, color: colors.textMuted, marginTop: 6 },

  list: { backgroundColor: colors.surface, borderRadius: 22, overflow: "hidden", ...softShadow },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 66 },
  divider: { position: "absolute", top: 0, left: 70, right: 0, height: 1, backgroundColor: colors.border },
  itemTitle: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text, lineHeight: 19 },
  itemSub: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted, marginTop: 1 },

  people: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  person: { width: 66, alignItems: "center", gap: 7 },
  ring: { width: 64, height: 64, borderRadius: 32, padding: 3, borderWidth: 2, borderColor: "transparent" },
  ringOn: { borderColor: "#2FA88C" },
  avatarBig: { flex: 1, borderRadius: 29, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  avatarBigText: { fontFamily, fontSize: 17, fontWeight: "700", color: colors.primary },
  addAvatar: { borderStyle: "dashed", borderWidth: 1.5, borderColor: colors.textMuted },
  personName: { fontFamily, fontSize: 12.5, fontWeight: "500", color: colors.text },
  avatarSmall: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  avatarSmallText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },

  device: { flexDirection: "row", alignItems: "center", gap: 14 },
  watch: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  note: { fontFamily, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginHorizontal: 6 }
});
