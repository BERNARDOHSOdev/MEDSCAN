import React, { useCallback, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Polyline } from "react-native-svg";
import BottomTab from "../components/BottomTab";
import { RecordArtwork } from "../components/HomeArtwork";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop, desktopPage, desktopContent } from "../utils/responsive";
import api from "../api/client";
import { dailyCare, agendaDateLabel } from "../utils/dailyCare";
import { careRoutes, localDate } from "../utils/careRecords";
import { kindColors } from "../utils/kindColors";
import { formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";
import { dayAndMonth, daysUntil, inDays, initials, measuredAgo, sparkPoints, sparkValues } from "../utils/homeOverview";

const EMPTY = { status: "loading", records: [], doses: [], vitals: [], cycle: null };

// Ring used by the medicine card and the cycle tile.
function Ring({ size, stroke, progress, color, track, children }) {
  const radius = (size - stroke) / 2, length = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, progress)) * length;
  return <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx={size / 2} cy={size / 2} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
      {filled > 0 ? <Circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={`${filled} ${length}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
    </Svg>
    {children}
  </View>;
}

function Sparkline({ values, color }) {
  const [width, setWidth] = useState(0);
  const height = 34;
  const points = sparkPoints(values, width, height);
  return <View style={{ height, marginTop: 10 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {points.length ? <Svg width={width} height={height}>
      <Polyline points={points.map(point => `${point.x},${point.y}`).join(" ")} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={points.at(-1).x} cy={points.at(-1).y} r={3.5} fill={color} />
    </Svg> : null}
  </View>;
}

export default function HomeScreen({ navigation }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const focused = useIsFocused();
  const { user, token } = useAuth();
  const tint = kindColors(colors, isDark);
  const [data, setData] = useState(EMPTY);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const today = localDate(now);

  useFocusEffect(useCallback(() => {
    let active = true;
    setNow(new Date());
    if (!token || !user) { setData({ ...EMPTY, status: "guest" }); return () => { active = false; }; }
    const day = localDate(new Date());
    Promise.all([
      api.get("/care?personId=self", { timeout: 60000 }),
      api.get("/monitoring/history?personId=self").catch(() => ({ data: { records: [] } })),
      api.get(`/health/cycle?personId=self&today=${day}`).catch(() => ({ data: null }))
    ]).then(([care, history, cycle]) => {
      if (!active) return;
      if (!Array.isArray(care.data?.records) || !Array.isArray(care.data?.doses)) throw new Error("Invalid agenda");
      setData({ status: "ready", records: care.data.records, doses: care.data.doses,
        vitals: Array.isArray(history.data?.records) ? history.data.records : [], cycle: cycle.data?.summary || null });
    }).catch(() => { if (active) setData({ ...EMPTY, status: "error" }); });
    return () => { active = false; };
  }, [token, user, revision]));

  const ready = data.status === "ready";
  const care = dailyCare(ready ? data.records : [], ready ? data.doses : [], now);
  const medication = care.medication;
  const appointment = care.appointment;
  const vaccine = care.vaccine;
  const pressureType = vitalType("bloodPressure"), weightType = vitalType("weight");
  const pressure = vitalHistory(data.vitals, pressureType);
  const weight = vitalHistory(data.vitals, weightType);
  const cycle = data.cycle?.cycleDay ? data.cycle : null;

  const firstName = user?.name?.split(" ")[0] || "";
  const dateLabel = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const openCare = (kind, extra = {}) => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), ...extra });
  const addCare = kind => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), newRecord: Date.now() });
  const needLogin = () => navigation.navigate("Login", { returnToPrevious: true });

  async function markTaken() {
    if (!medication || saving) return;
    setSaving(true);
    try { await api.post(`/care/${medication.record._id}/doses`, { date: medication.date, time: medication.time }); setRevision(value => value + 1); }
    catch (_) { openCare("medication", { agendaDate: medication.date }); }
    finally { setSaving(false); }
  }

  const heroColors = isDark ? ["#064C40", "#0A3A36"] : ["#07584F", "#09937B"];
  const medicineCard = () => {
    if (data.status === "guest") return <View style={styles.heroBody}>
      <Text style={styles.eyebrow}>SEU DIA</Text>
      <Text style={styles.heroTitle}>Entre para ver seus remédios e consultas</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={needLogin} style={styles.ctaSolid}><Text style={styles.ctaSolidText}>Entrar na minha conta</Text></TouchableOpacity></View>
    </View>;
    if (data.status === "loading") return <View style={[styles.heroBody, styles.center]} accessibilityLiveRegion="polite"><ActivityIndicator color="#FFFFFF" /><Text style={styles.heroSub}>Carregando seu dia…</Text></View>;
    if (data.status === "error") return <View style={styles.heroBody}>
      <Text style={styles.eyebrow}>SEU DIA</Text>
      <Text style={styles.heroTitle} accessibilityRole="alert">Não foi possível carregar sua agenda</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={() => setRevision(value => value + 1)} style={styles.ctaSolid}><MaterialCommunityIcons name="refresh" size={17} color={colors.onCta} /><Text style={styles.ctaSolidText}>Tentar de novo</Text></TouchableOpacity></View>
    </View>;
    if (!medication) return <View style={styles.heroBody}>
      <Text style={styles.eyebrow}>{care.pendingEarlier ? "REMÉDIOS DE HOJE" : "PRÓXIMO REMÉDIO"}</Text>
      <Text style={styles.heroTitle}>{care.pendingEarlier ? "Horários sem confirmação" : "Nenhum horário programado"}</Text>
      <Text style={styles.heroSub}>{care.pendingEarlier ? "Confira na sua rotina o que já foi tomado." : "Adicione sua receita e o MEDSCAN mostra o próximo horário aqui."}</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={() => care.pendingEarlier ? openCare("medication", { agendaDate: today }) : addCare("medication")} style={styles.ctaSolid}>
        <MaterialCommunityIcons name={care.pendingEarlier ? "calendar-check-outline" : "plus"} size={17} color={colors.onCta} /><Text style={styles.ctaSolidText}>{care.pendingEarlier ? "Ver rotina" : "Adicionar remédio"}</Text></TouchableOpacity></View>
    </View>;
    const isToday = medication.date === today;
    return <View style={styles.heroBody}>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow}>{`PRÓXIMO REMÉDIO · ${isToday ? "" : `${agendaDateLabel(medication.date, now).toUpperCase()} `}${medication.time}`}</Text>
          <Text style={styles.heroTitle} numberOfLines={2}>{medication.record.name}</Text>
          <Text style={styles.heroSub} numberOfLines={2}>{medication.record.dose || "Dose não informada"}</Text>
        </View>
        {care.dosesToday ? <Ring size={66} stroke={7} progress={care.takenToday / care.dosesToday} color={colors.cta} track="rgba(255,255,255,0.18)">
          <Text style={styles.ringValue}>{`${care.takenToday}/${care.dosesToday}`}</Text><Text style={styles.ringCaption}>hoje</Text>
        </Ring> : null}
      </View>
      {care.pendingEarlier ? <Text style={styles.heroNote}>{`${care.pendingEarlier} ${care.pendingEarlier === 1 ? "horário anterior sem confirmação" : "horários anteriores sem confirmação"}`}</Text> : null}
      <View style={styles.heroActions}>
        {isToday ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar que tomei ${medication.record.name} das ${medication.time}`} disabled={saving} onPress={markTaken} style={styles.ctaSolid}>
          {saving ? <ActivityIndicator size="small" color={colors.onCta} /> : <MaterialCommunityIcons name="check" size={17} color={colors.onCta} />}<Text style={styles.ctaSolidText}>Tomei</Text>
        </TouchableOpacity> : null}
        <TouchableOpacity accessibilityRole="button" onPress={() => openCare("medication", { agendaDate: medication.date })} style={styles.ctaGhost}>
          <MaterialCommunityIcons name="calendar-check-outline" size={17} color="#FFFFFF" /><Text style={styles.ctaGhostText}>Ver rotina</Text>
        </TouchableOpacity>
      </View>
    </View>;
  };

  const tileLabel = (icon, label, color) => <View style={styles.tileHead}><MaterialCommunityIcons name={icon} size={17} color={color} /><Text style={[styles.tileLabel, { color }]}>{label}</Text></View>;
  const emptyTile = text => <><Text style={[styles.tileBig, { color: colors.textMuted, marginTop: "auto" }]}>—</Text><Text style={styles.tileAction}>{text}</Text></>;
  const tileStyle = [styles.tile, desktop && styles.tileDesktop];

  const appointmentDays = appointment ? daysUntil(appointment.date, today) : null;
  const appointmentTile = <TouchableOpacity key="appointment" accessibilityRole="button" style={tileStyle}
    accessibilityLabel={appointment ? `Consulta: ${appointment.name}, ${inDays(appointmentDays)} às ${appointment.time}` : "Consulta: nenhuma marcada. Agendar"}
    onPress={() => !token ? needLogin() : appointment ? openCare("appointment", { agendaDate: appointment.date }) : addCare("appointment")}>
    {tileLabel("calendar-clock", "Consulta", tint.appointment)}
    {appointment ? <>
      <Text style={[styles.tileBig, { marginTop: "auto" }]}>{dayAndMonth(appointment.date).day}<Text style={styles.tileUnit}> {dayAndMonth(appointment.date).month}</Text></Text>
      <Text style={styles.tileTitle} numberOfLines={1}>{appointment.name}</Text>
      <Text style={styles.tileCaption} numberOfLines={1}>{`${inDays(appointmentDays)} · ${appointment.time}`}</Text>
    </> : emptyTile("Agendar")}
  </TouchableOpacity>;

  const cycleTile = <TouchableOpacity key="cycle" accessibilityRole="button" style={tileStyle}
    accessibilityLabel={cycle ? `Ciclo: dia ${cycle.cycleDay}` : "Ciclo: sem registros. Registrar menstruação"}
    onPress={() => token ? navigation.navigate("Cycle", { personId: "self" }) : needLogin()}>
    {tileLabel("water-outline", "Ciclo", tint.cycle)}
    {cycle ? <>
      <View style={{ marginTop: 10 }}><Ring size={70} stroke={7} progress={cycle.cycleDay / (cycle.averageCycle || 28)} color={tint.cycle} track={`${tint.cycle}26`}>
        <Text style={styles.ringSmall}>DIA</Text><Text style={styles.ringNumber}>{cycle.cycleDay}</Text>
      </Ring></View>
      <Text style={[styles.tileCaption, { marginTop: 8 }]} numberOfLines={2}>{cycle.daysUntilNext == null ? "Registre mais ciclos para prever" : cycle.daysUntilNext < 0 ? `Atraso de ${-cycle.daysUntilNext} ${cycle.daysUntilNext === -1 ? "dia" : "dias"}` : `Menstruação ${cycle.daysUntilNext <= 1 ? inDays(cycle.daysUntilNext) : `em ~${cycle.daysUntilNext} dias`}`}</Text>
    </> : emptyTile("Registrar menstruação")}
  </TouchableOpacity>;

  const vitalTile = (type, history, key) => {
    const latest = history[0], previous = history[1];
    const mainKey = type.fields[0].key;
    const change = latest && previous ? latest.value[mainKey] - previous.value[mainKey] : null;
    const caption = !latest ? null : type.id === "weight" && change
      ? `${change > 0 ? "↑" : "↓"} ${Math.abs(Number(change.toFixed(1))).toString().replace(".", ",")} kg · ${measuredAgo(latest.time)}`
      : `${type.unit} · ${measuredAgo(latest.time)}`;
    return <TouchableOpacity key={key} accessibilityRole="button" style={tileStyle}
      accessibilityLabel={latest ? `${type.short}: ${formatVital(latest.value, type)} ${type.unit}. Abrir histórico` : `${type.short}: sem registro. Registrar`}
      onPress={() => navigation.navigate("Vitals", latest ? { type: type.id } : { record: type.id })}>
      {tileLabel(type.icon, type.short, tint.vital)}
      {latest ? <>
        <Text style={[styles.tileBig, { marginTop: 12 }]}>{formatVital(latest.value, type)}{type.id === "weight" ? <Text style={styles.tileUnit}> kg</Text> : null}</Text>
        <Text style={styles.tileCaption} numberOfLines={1}>{caption}</Text>
        <Sparkline values={sparkValues(history, mainKey)} color={tint.vital} />
      </> : emptyTile("Registrar")}
    </TouchableOpacity>;
  };

  const shortcut = (icon, color, title, subtitle, onPress) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`} onPress={onPress} style={[styles.shortcut, desktop && { flex: 1 }]}>
    <View style={[styles.icon, { backgroundColor: `${color}1F` }]}><MaterialCommunityIcons name={icon} size={21} color={color} /></View>
    <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowSub}>{subtitle}</Text></View>
    <View style={styles.arrow}><MaterialCommunityIcons name="arrow-right" size={18} color={colors.background} /></View>
  </TouchableOpacity>;

  const vaccineDays = vaccine ? daysUntil(vaccine.date, today) : null;

  const greeting = <View style={desktop && { flex: 1 }}>
    <Text style={styles.date}>{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</Text>
    <Text accessibilityRole="header" style={[styles.hello, desktop && styles.helloDesktop]}>{firstName ? `Olá, ${firstName}` : "Olá"}</Text>
  </View>;
  const topButtons = <View style={styles.topActions}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Notificações" onPress={() => navigation.navigate("Notifications")} style={styles.roundButton}><MaterialCommunityIcons name="bell-outline" size={21} color={colors.primary} /></TouchableOpacity>
    {initials(user?.name) ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir perfil" onPress={() => navigation.navigate("Profile")} style={styles.avatar}><Text style={styles.avatarText}>{initials(user?.name)}</Text></TouchableOpacity> : null}
  </View>;
  const ask = <TouchableOpacity accessibilityRole="button" accessibilityLabel="Conversar com a IA sobre como você está se sentindo" onPress={() => navigation.navigate("Analyze", { type: "symptoms" })} style={[styles.ask, desktop && styles.askDesktop]} activeOpacity={0.85}>
    <LinearGradient colors={["#15B497", "#076457"]} style={styles.askIcon}><MaterialCommunityIcons name="creation" size={18} color="white" /></LinearGradient>
    <Text style={styles.askText} numberOfLines={1}>Como você está se sentindo hoje?</Text>
    {desktop ? <MaterialCommunityIcons name="arrow-right" size={20} color={colors.primary} /> : null}
  </TouchableOpacity>;
  const hero = <LinearGradient colors={heroColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, desktop && styles.heroDesktop]}>
    <View pointerEvents="none" style={styles.heroHalo} />
    {medicineCard()}
  </LinearGradient>;
  const tiles = <View style={[styles.grid, desktop && styles.gridDesktop]}>
    {appointmentTile}
    {cycleTile}
    {vitalTile(pressureType, pressure, "pressure")}
    {vitalTile(weightType, weight, "weight")}
  </View>;
  const vaccineRow = <TouchableOpacity accessibilityRole="button" style={[styles.wide, desktop && styles.sideRow]}
    accessibilityLabel={vaccine ? `Vacina ${vaccine.record.name} prevista ${inDays(vaccineDays)}` : "Vacinação: ver minha carteira"}
    onPress={() => token ? openCare("vaccine", vaccine ? { agendaDate: vaccine.date } : {}) : needLogin()}>
    <View style={[styles.icon, { backgroundColor: `${tint.vaccine}1F` }]}><MaterialCommunityIcons name="needle" size={21} color={tint.vaccine} /></View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.rowTitle} numberOfLines={1}>{vaccine ? vaccine.record.name : "Vacinação"}</Text>
      <Text style={styles.rowSub} numberOfLines={1}>{vaccine ? `Vacina prevista para ${agendaDateLabel(vaccine.date, now).toLowerCase()}${vaccineDays > 1 ? ` · ${inDays(vaccineDays)}` : ""}` : "Registre as doses da sua carteira"}</Text>
    </View>
    <MaterialCommunityIcons name="chevron-right" size={21} color={colors.textMuted} />
  </TouchableOpacity>;
  // The animated record card from the original MEDSCAN home.
  const recordCard = <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir prontuário: exames, consultas, remédios e relatos" onPress={() => navigation.navigate("History")} activeOpacity={0.9} style={[styles.recordCard, desktop && styles.recordDesktop]}>
    <LinearGradient colors={isDark ? ["#064C40", "#092C2B"] : ["#07584F", "#09937B"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFillObject} />
    <View pointerEvents="none" style={styles.heroHalo} />
    <Text style={styles.eyebrow}>SEU PRONTUÁRIO</Text>
    <Text style={styles.recordTitle}>Seu histórico, mais claro.</Text>
    <Text style={styles.recordCopy}>Exames, consultas, remédios e relatos organizados num só lugar.</Text>
    <View style={styles.recordArt}><RecordArtwork active={focused} /></View>
    <View style={styles.recordCta}><Text style={styles.ctaSolidText}>Abrir prontuário</Text><MaterialCommunityIcons name="arrow-top-right" size={18} color={colors.onCta} /></View>
  </TouchableOpacity>;
  const shortcuts = [
    shortcut("stethoscope", tint.appointment, "Modo consulta", appointment && appointmentDays <= 7 ? `Consulta ${inDays(appointmentDays)}: veja o que mudou desde a última` : "O que mudou desde a última consulta", () => token ? navigation.navigate("ConsultationMode") : needLogin())
  ];

  return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, desktop && desktopContent, desktop && styles.desktopWidth]}>
        {desktop ? <>
          {/* Computer: greeting and IA on one line, medicine card beside the list, tiles in one row. */}
          <View style={styles.desktopHead}>{greeting}{topButtons}</View>
          {ask}
          <View style={styles.desktopRow}>
            <View style={styles.desktopMain}>{hero}</View>
            <View style={styles.desktopSide}>{recordCard}</View>
          </View>
          <Text style={styles.sectionTitle}>Seu painel</Text>
          {tiles}
          <View style={[styles.desktopRow, { marginTop: 12 }]}>
            <View style={styles.desktopHalf}>{vaccineRow}</View>
            <View style={styles.desktopHalf}>{shortcuts[0]}</View>
          </View>
        </> : <>
          <View style={styles.topBar}>
            <LinearGradient colors={["#15B497", "#076457"]} style={styles.brandMark}><MaterialCommunityIcons name="pulse" size={22} color="white" /></LinearGradient>
            {topButtons}
          </View>
          {greeting}
          {ask}
          {hero}
          {tiles}
          {vaccineRow}
          {recordCard}
          <View style={styles.shortcuts}>{shortcuts.map((item, index) => <React.Fragment key={index}>{item}</React.Fragment>)}</View>
        </>}
      </ScrollView>
      <BottomTab navigation={navigation} active="Home" />
    </SafeAreaView>
  );
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 120 },
  desktopWidth: { maxWidth: 1120, paddingTop: 36 },
  desktopHead: { flexDirection: "row", alignItems: "flex-end", gap: 16 },
  helloDesktop: { fontSize: 36, letterSpacing: -1.2 },
  askDesktop: { marginTop: 22, paddingVertical: 14, paddingHorizontal: 16 },
  heroDesktop: { marginTop: 0, flex: 1, justifyContent: "center", paddingVertical: 8 },
  desktopRow: { flexDirection: "row", alignItems: "stretch", gap: 16, marginTop: 16 },
  desktopMain: { flex: 1.35, minWidth: 0 },
  desktopSide: { flex: 1, minWidth: 0, gap: 12, justifyContent: "space-between" },
  sideRow: { marginTop: 0, flex: 1 },
  desktopHalf: { flex: 1, minWidth: 0 },
  recordCard: { marginTop: 12, minHeight: 214, padding: 20, borderRadius: 24, overflow: "hidden" },
  recordDesktop: { marginTop: 0, flex: 1 },
  recordTitle: { fontFamily, fontSize: 22, fontWeight: "700", letterSpacing: -0.5, color: "#FFFFFF", marginTop: 10, paddingRight: 96 },
  recordCopy: { fontFamily, fontSize: 13, lineHeight: 19, color: "#D4F4EA", marginTop: 6, paddingRight: 110 },
  recordArt: { position: "absolute", right: -8, bottom: -6 },
  recordCta: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start", minHeight: 44, paddingHorizontal: 16, borderRadius: 13, backgroundColor: colors.cta, marginTop: "auto" },
  sectionTitle: { fontFamily, fontSize: 17, fontWeight: "700", letterSpacing: -0.3, color: colors.text, marginTop: 28 },
  gridDesktop: { marginTop: 12 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginBottom: 16 },
  brandMark: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  topActions: { flexDirection: "row", gap: 8 },
  roundButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  avatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary },
  date: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.textMuted },
  hello: { fontFamily, fontSize: 30, fontWeight: "700", letterSpacing: -1, color: colors.text, marginTop: 2 },
  ask: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  askIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  askText: { flex: 1, fontFamily, fontSize: 15, color: colors.textMuted },
  hero: { marginTop: 16, borderRadius: 24, overflow: "hidden" },
  heroHalo: { position: "absolute", right: -60, bottom: -95, width: 220, height: 220, borderRadius: 110, borderWidth: 26, borderColor: "rgba(255,255,255,0.05)" },
  heroBody: { padding: 18, gap: 4 },
  center: { alignItems: "center", paddingVertical: 34, gap: 10 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  eyebrow: { fontFamily, fontSize: 10.5, fontWeight: "700", letterSpacing: 1.1, color: "#C9F1E5" },
  heroTitle: { fontFamily, fontSize: 23, fontWeight: "700", letterSpacing: -0.5, color: "#FFFFFF", marginTop: 6 },
  heroSub: { fontFamily, fontSize: 13, lineHeight: 19, color: "#D4F4EA", marginTop: 2 },
  heroNote: { fontFamily, fontSize: 12, fontWeight: "600", color: "#FFE3B0", marginTop: 8 },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  ctaSolid: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingHorizontal: 16, borderRadius: 13, backgroundColor: colors.cta },
  ctaSolidText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.onCta },
  ctaGhost: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingHorizontal: 16, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.13)" },
  ctaGhostText: { fontFamily, fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  ringValue: { fontFamily, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
  ringCaption: { fontFamily, fontSize: 10, color: "#D4F4EA" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12, marginTop: 14 },
  tile: { width: "48.3%", minHeight: 158, padding: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tileDesktop: { width: "23.9%", minHeight: 176, padding: 16 },
  tileHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  tileLabel: { fontFamily, fontSize: 13, fontWeight: "700" },
  tileBig: { fontFamily, fontSize: 28, fontWeight: "700", letterSpacing: -0.8, color: colors.text },
  tileUnit: { fontFamily, fontSize: 13, fontWeight: "600", letterSpacing: 0, color: colors.textMuted },
  tileTitle: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.text },
  tileCaption: { fontFamily, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 2 },
  tileAction: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary, marginTop: 2 },
  ringSmall: { fontFamily, fontSize: 9, fontWeight: "700", color: colors.textMuted },
  ringNumber: { fontFamily, fontSize: 20, fontWeight: "700", color: colors.text, lineHeight: 23 },
  wide: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, padding: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  rowSub: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  shortcuts: { gap: 10, marginTop: 12 },
  shortcut: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  arrow: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary }
});
