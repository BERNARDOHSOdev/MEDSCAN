import React, { useCallback, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, LinearGradient as SvgLinear, Polyline, RadialGradient, Rect, Stop } from "react-native-svg";
import BottomTab from "../components/BottomTab";
import { CapsuleArtwork, RecordArtwork } from "../components/HomeArtwork";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop, desktopPage, desktopContent } from "../utils/responsive";
import api from "../api/client";
import { dailyCare, agendaDateLabel } from "../utils/dailyCare";
import { careRoutes, localDate } from "../utils/careRecords";
import { kindColors } from "../utils/kindColors";
import { formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";
import { dayAndMonth, daysUntil, greetingFor, inDays, initials, measuredAgo, shortName, sparkPoints, sparkValues } from "../utils/homeOverview";

const EMPTY = { status: "loading", records: [], doses: [], vitals: [], cycle: null };

// Apple-like palette for the Início cards, in MEDSCAN greens.
const PALETTE = {
  light: { deepA: "#0A2722", deepB: "#13493F", deepC: "#1C6B5B", mintA: "#EAF6F1", mintB: "#CDEBDF", mintInk: "#0E3B33", recA: "#127A66", recB: "#0B3F36", recGlow: "#2FA88C", soft: "#F1F5F3" },
  dark: { deepA: "#0B2621", deepB: "#124A3F", deepC: "#1E7564", mintA: "#122823", mintB: "#163A31", mintInk: "#D8F2E8", recA: "#0F5A4C", recB: "#08241F", recGlow: "#1E7564", soft: "#18231F" }
};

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

// Card background like the prototype: a soft radial light over a diagonal gradient.
function GlowBackground({ from, to, glow, glowOpacity = 1, cx = "100%", cy = "0%", r = "120%", stop = 0.55 }) {
  const id = React.useId().replace(/:/g, "");
  return <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
    <Defs>
      <SvgLinear id={`l${id}`} x1="0" y1="0" x2="0.75" y2="1"><Stop offset="0" stopColor={from} /><Stop offset="0.7" stopColor={to} /><Stop offset="1" stopColor={to} /></SvgLinear>
      <RadialGradient id={`r${id}`} cx={cx} cy={cy} r={r} fx={cx} fy={cy} gradientUnits="objectBoundingBox"><Stop offset="0" stopColor={glow} stopOpacity={glowOpacity} /><Stop offset={stop} stopColor={glow} stopOpacity="0" /></RadialGradient>
    </Defs>
    <Rect x="0" y="0" width="100%" height="100%" fill={`url(#l${id})`} />
    <Rect x="0" y="0" width="100%" height="100%" fill={`url(#r${id})`} />
  </Svg>;
}

function Sparkline({ values, color, height = 26 }) {
  const [width, setWidth] = useState(0);
  const points = sparkPoints(values, width, height, 3);
  return <View style={{ height, marginTop: 8 }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {points.length ? <Svg width={width} height={height}>
      <Polyline points={points.map(point => `${point.x},${point.y}`).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg> : null}
  </View>;
}

export default function HomeScreen({ navigation }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const focused = useIsFocused();
  const { user, token } = useAuth();
  const tint = kindColors(colors, isDark);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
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
  const cycle = data.cycle?.cycleDay ? data.cycle : null;
  const vitalsShown = ["bloodPressure", "heartRate", "weight"].map(id => { const type = vitalType(id); return { type, history: vitalHistory(data.vitals, type) }; });

  const openCare = (kind, extra = {}) => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), ...extra });
  const addCare = kind => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), newRecord: Date.now() });
  const needLogin = () => navigation.navigate("Login", { returnToPrevious: true });
  const signedIn = Boolean(token);

  async function markTaken() {
    if (!medication || saving) return;
    setSaving(true);
    try { await api.post(`/care/${medication.record._id}/doses`, { date: medication.date, time: medication.time }); setRevision(value => value + 1); }
    catch (_) { openCare("medication", { agendaDate: medication.date }); }
    finally { setSaving(false); }
  }

  // ---------- pieces ----------
  const userInitials = initials(user?.name);
  const avatar = userInitials ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir perfil" onPress={() => navigation.navigate("Profile")}>
    <LinearGradient colors={["#5FD3B4", "#0F7A66"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarRing}><View style={styles.avatarInner}><Text style={styles.avatarText}>{userInitials}</Text></View></LinearGradient>
  </TouchableOpacity> : <View />;
  const bell = <TouchableOpacity accessibilityRole="button" accessibilityLabel="Notificações" onPress={() => navigation.navigate("Notifications")} style={styles.circleButton}><MaterialCommunityIcons name="bell-outline" size={21} color={colors.text} /></TouchableOpacity>;
  const greeting = <View>
    <Text style={styles.hi}>{greetingFor(now.getHours())}</Text>
    <Text accessibilityRole="header" style={[styles.name, desktop && styles.nameDesktop]} numberOfLines={1}>{shortName(user?.name) || "bem-vindo"}</Text>
  </View>;
  const ask = <TouchableOpacity accessibilityRole="button" accessibilityLabel="Conversar com a IA sobre como você está se sentindo" onPress={() => navigation.navigate("Analyze", { type: "symptoms" })} activeOpacity={0.85} style={[styles.ask, desktop && { flex: 1, marginTop: 0 }]}>
    <MaterialCommunityIcons name="creation" size={19} color={colors.primaryMedium} />
    <Text style={styles.askText} numberOfLines={1}>Como você está se sentindo hoje?</Text>
    <LinearGradient colors={[pal.deepB, pal.deepA]} style={styles.askGo}><MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" /></LinearGradient>
  </TouchableOpacity>;

  const heroContent = () => {
    if (data.status === "guest") return <>
      <Text style={styles.heroLabel}>Seu dia</Text>
      <Text style={styles.heroTitle}>Entre para ver seus remédios e consultas</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={needLogin} style={styles.pillWhite}><Text style={styles.pillWhiteText}>Entrar na minha conta</Text></TouchableOpacity></View>
    </>;
    if (data.status === "loading") return <View style={styles.heroLoading} accessibilityLiveRegion="polite"><ActivityIndicator color="#FFFFFF" /><Text style={styles.heroSub}>Carregando seu dia…</Text></View>;
    if (data.status === "error") return <>
      <Text style={styles.heroLabel}>Seu dia</Text>
      <Text style={styles.heroTitle} accessibilityRole="alert">Não foi possível carregar sua agenda</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={() => setRevision(value => value + 1)} style={styles.pillWhite}><MaterialCommunityIcons name="refresh" size={17} color="#0A2722" /><Text style={styles.pillWhiteText}>Tentar de novo</Text></TouchableOpacity></View>
    </>;
    if (!medication) return <>
      <Text style={styles.heroLabel}>{care.pendingEarlier ? "Remédios de hoje" : "Próximo remédio"}</Text>
      <Text style={styles.heroTitle}>{care.pendingEarlier ? "Horários sem confirmação" : "Nenhum horário programado"}</Text>
      <Text style={[styles.heroSub, styles.heroText]}>{care.pendingEarlier ? "Confira na sua rotina o que já foi tomado." : "Adicione sua receita e o MEDSCAN mostra o próximo horário aqui."}</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={() => care.pendingEarlier ? openCare("medication", { agendaDate: today }) : addCare("medication")} style={styles.pillWhite}>
        <MaterialCommunityIcons name={care.pendingEarlier ? "calendar-check-outline" : "plus"} size={17} color="#0A2722" /><Text style={styles.pillWhiteText}>{care.pendingEarlier ? "Ver rotina" : "Adicionar remédio"}</Text></TouchableOpacity></View>
    </>;
    const isToday = medication.date === today;
    return <>
      <Text style={styles.heroLabel}>{isToday ? "Próximo remédio" : `Próximo remédio · ${agendaDateLabel(medication.date, now).toLowerCase()}`}</Text>
      <Text style={[styles.heroTime, desktop && styles.heroTimeDesktop]}>{medication.time}</Text>
      <Text style={[styles.heroMed, styles.heroText]} numberOfLines={1}>{medication.record.name}</Text>
      <Text style={[styles.heroSub, styles.heroText]} numberOfLines={1}>{medication.record.dose || "Dose não informada"}</Text>
      {care.pendingEarlier ? <Text style={styles.heroNote}>{`${care.pendingEarlier} ${care.pendingEarlier === 1 ? "horário anterior sem confirmação" : "horários anteriores sem confirmação"}`}</Text> : null}
      <View style={styles.heroActions}>
        {isToday ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar que tomei ${medication.record.name} das ${medication.time}`} disabled={saving} onPress={markTaken} style={styles.pillWhite}>
          {saving ? <ActivityIndicator size="small" color="#0A2722" /> : <MaterialCommunityIcons name="check" size={17} color="#0A2722" />}<Text style={styles.pillWhiteText}>Tomei</Text>
        </TouchableOpacity> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver rotina de remédios" onPress={() => openCare("medication", { agendaDate: medication.date })} style={styles.pillGlass}>
          <Text style={styles.pillGlassText}>{care.dosesToday ? `${care.takenToday} de ${care.dosesToday} hoje` : "Ver rotina"}</Text>
        </TouchableOpacity>
      </View>
    </>;
  };
  const hero = <View style={[styles.hero, desktop && styles.heroDesktop]}>
    <GlowBackground from={pal.deepB} to={pal.deepA} glow={pal.deepC} />
    <View pointerEvents="none" style={[styles.heroArt, desktop && styles.heroArtDesktop]}><CapsuleArtwork active={focused} size={desktop ? 1.3 : 1} /></View>
    {heroContent()}
  </View>;

  const overview = <LinearGradient colors={[pal.mintA, pal.mintB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.overview, desktop && styles.fill]}>
    <View style={styles.overviewTop}>
      <Text style={[styles.cardTitle, { color: pal.mintInk }]}>Suas medições</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Vitals")} style={styles.chip}><Text style={[styles.chipText, { color: pal.mintInk }]}>Ver todas</Text><MaterialCommunityIcons name="chevron-right" size={15} color={pal.mintInk} /></TouchableOpacity>
    </View>
    <View style={[styles.cols, desktop && { marginTop: "auto" }]}>
      {vitalsShown.map(({ type, history }, index) => {
        const latest = history[0];
        const label = type.id === "heartRate" ? "Pulso" : type.short;
        return <TouchableOpacity key={type.id} accessibilityRole="button" accessibilityLabel={latest ? `${label}: ${formatVital(latest.value, type)} ${type.unit}, ${measuredAgo(latest.time)}` : `${label}: sem registro. Registrar`}
          onPress={() => navigation.navigate("Vitals", latest ? { type: type.id } : { record: type.id })} style={[styles.col, index > 0 && [styles.colLine, { borderColor: `${pal.mintInk}22` }]]}>
          <Text style={[styles.colKey, { color: pal.mintInk }]}>{label}</Text>
          <Text style={[styles.colValue, { color: latest ? pal.mintInk : colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>{latest ? formatVital(latest.value, type) : "—"}</Text>
          <View style={styles.colUnitRow}><Text style={[styles.colUnit, { color: latest ? pal.mintInk : colors.primary }]}>{latest ? type.unit : "Registrar"}</Text>{latest ? <MaterialCommunityIcons name={type.icon} size={14} color={tint.vital} /> : null}</View>
          {latest ? <Sparkline values={sparkValues(history, type.fields[0].key)} color={tint.vital} /> : <View style={{ height: 34 }} />}
        </TouchableOpacity>;
      })}
    </View>
  </LinearGradient>;

  const badge = (icon, color) => <View style={[styles.badge, { backgroundColor: `${color}22` }]}><MaterialCommunityIcons name={icon} size={16} color={color} /></View>;
  const appointmentDays = appointment ? daysUntil(appointment.date, today) : null;
  const appointmentTile = <TouchableOpacity accessibilityRole="button" style={[styles.card, styles.tile, styles.fill]}
    accessibilityLabel={appointment ? `Consulta: ${appointment.name}, ${inDays(appointmentDays)} às ${appointment.time}` : "Consulta: nenhuma marcada. Agendar"}
    onPress={() => !signedIn ? needLogin() : appointment ? openCare("appointment", { agendaDate: appointment.date }) : addCare("appointment")}>
    <View style={styles.tileHead}>{badge("calendar-clock", tint.appointment)}<Text style={styles.tileLabel}>Consulta</Text></View>
    {appointment ? <>
      <Text style={styles.tileBig}>{dayAndMonth(appointment.date).day}<Text style={styles.tileUnit}> {dayAndMonth(appointment.date).month}</Text></Text>
      <Text style={styles.tileTitle} numberOfLines={1}>{appointment.name}</Text>
      <Text style={styles.tileCaption} numberOfLines={1}>{`${inDays(appointmentDays)} · ${appointment.time}`}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Agendar</Text></>}
  </TouchableOpacity>;
  const cycleTile = <TouchableOpacity accessibilityRole="button" style={[styles.card, styles.tile, styles.fill]}
    accessibilityLabel={cycle ? `Ciclo: dia ${cycle.cycleDay}` : "Ciclo: sem registros. Registrar menstruação"}
    onPress={() => signedIn ? navigation.navigate("Cycle", { personId: "self" }) : needLogin()}>
    <View style={styles.tileHead}>{badge("water-outline", tint.cycle)}<Text style={styles.tileLabel}>Ciclo</Text></View>
    {cycle ? <>
      <View style={{ marginTop: 12 }}><Ring size={72} stroke={7} progress={cycle.cycleDay / (cycle.averageCycle || 28)} color={tint.cycle} track={`${tint.cycle}26`}>
        <Text style={styles.ringSmall}>DIA</Text><Text style={styles.ringNumber}>{cycle.cycleDay}</Text>
      </Ring></View>
      <Text style={[styles.tileCaption, { marginTop: "auto", paddingTop: 8 }]} numberOfLines={2}>{cycle.daysUntilNext == null ? "Registre mais ciclos para prever" : cycle.daysUntilNext < 0 ? `Atraso de ${-cycle.daysUntilNext} ${cycle.daysUntilNext === -1 ? "dia" : "dias"}` : `Menstruação ${cycle.daysUntilNext <= 1 ? inDays(cycle.daysUntilNext) : `em ~${cycle.daysUntilNext} dias`}`}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Registrar menstruação</Text></>}
  </TouchableOpacity>;

  const quickItems = [
    { icon: "file-document-outline", label: "Prontuário", on: true, go: () => navigation.navigate("History") },
    { icon: "card-account-details-star-outline", label: "Emergência", go: () => signedIn ? navigation.navigate("EmergencyCard") : needLogin() },
    { icon: "needle", label: "Vacinas", go: () => signedIn ? openCare("vaccine") : needLogin() },
    { icon: "flask-outline", label: "Exames", go: () => signedIn ? navigation.navigate("LabResults", { personId: "self" }) : needLogin() }
  ];
  const quick = <View style={[styles.card, styles.quick, desktop && styles.fill]}>
    <Text style={styles.cardTitle}>Acesso rápido</Text>
    <View style={[styles.quickRow, desktop && { marginTop: "auto" }]}>
      {quickItems.map(item => <TouchableOpacity key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.go} style={styles.quickItem}>
        {item.on ? <LinearGradient colors={[pal.mintA, pal.mintB]} style={[styles.quickCircle, { borderWidth: 0 }]}><MaterialCommunityIcons name={item.icon} size={25} color={colors.primary} /></LinearGradient>
          : <View style={[styles.quickCircle, { backgroundColor: pal.soft }]}><MaterialCommunityIcons name={item.icon} size={25} color={colors.text} /></View>}
        <Text style={styles.quickLabel} numberOfLines={1} adjustsFontSizeToFit>{item.label}</Text>
      </TouchableOpacity>)}
    </View>
  </View>;

  const recordCard = <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir prontuário: exames, consultas, remédios e relatos" onPress={() => navigation.navigate("History")} activeOpacity={0.9} style={[styles.record, desktop && styles.recordDesktop]}>
    <GlowBackground from={pal.recA} to={pal.recB} glow={pal.recGlow} cx="85%" cy="20%" r="95%" stop={0.6} />
    <Text style={styles.heroLabel}>Seu prontuário</Text>
    <Text style={[styles.recordTitle, desktop && styles.recordTitleDesktop]}>Seu histórico, mais claro.</Text>
    <Text style={styles.recordCopy}>Exames, consultas, remédios e relatos num só lugar.</Text>
    <View style={[styles.recordArt, desktop && styles.recordArtDesktop]}><RecordArtwork active={focused} /></View>
    <Text style={styles.recordCta}>Abrir prontuário</Text>
    <View style={styles.recordArrow}><MaterialCommunityIcons name="arrow-top-right" size={19} color="#0A2722" /></View>
  </TouchableOpacity>;

  const vaccineDays = vaccine ? daysUntil(vaccine.date, today) : null;
  const vaccineRow = <TouchableOpacity accessibilityRole="button" style={[styles.rowCard, desktop && styles.fill]}
    accessibilityLabel={vaccine ? `Vacina ${vaccine.record.name} prevista ${inDays(vaccineDays)}` : "Vacinação: ver minha carteira"}
    onPress={() => signedIn ? openCare("vaccine", vaccine ? { agendaDate: vaccine.date } : {}) : needLogin()}>
    <LinearGradient colors={[colors.surface, colors.surface, pal.mintA]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFillObject} />
    <View style={[styles.rowIcon, { backgroundColor: `${tint.vaccine}22` }]}><MaterialCommunityIcons name="needle" size={23} color={tint.vaccine} /></View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.rowTitle} numberOfLines={1}>{vaccine ? vaccine.record.name : "Vacinação"}</Text>
      <Text style={styles.rowSub} numberOfLines={1}>{vaccine ? `Prevista para ${agendaDateLabel(vaccine.date, now).toLowerCase()}${vaccineDays > 1 ? ` · ${inDays(vaccineDays)}` : ""}` : "Registre as doses da sua carteira"}</Text>
    </View>
    <View style={styles.circleSmall}><MaterialCommunityIcons name="chevron-right" size={19} color={colors.text} /></View>
  </TouchableOpacity>;
  const modeRow = <TouchableOpacity accessibilityRole="button" style={[styles.rowCard, desktop && styles.fill]}
    accessibilityLabel="Modo consulta: o que mudou desde a última consulta" onPress={() => signedIn ? navigation.navigate("ConsultationMode") : needLogin()}>
    <View style={[styles.rowIcon, { backgroundColor: `${tint.appointment}22` }]}><MaterialCommunityIcons name="stethoscope" size={23} color={tint.appointment} /></View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.rowTitle}>Modo consulta</Text>
      <Text style={styles.rowSub} numberOfLines={2}>{appointment && appointmentDays <= 7 ? `Consulta ${inDays(appointmentDays)}: veja o que mudou desde a última` : "O que mudou desde a última consulta"}</Text>
    </View>
    <LinearGradient colors={[pal.deepB, pal.deepA]} style={styles.circleSmall}><MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" /></LinearGradient>
  </TouchableOpacity>;

  return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, desktop && desktopContent, desktop && styles.desktopWidth]}>
        {desktop ? <>
          <View style={styles.desktopHead}>
            <View style={{ flex: 1 }}>{greeting}</View>
            <View style={styles.desktopAsk}>{ask}{bell}</View>
          </View>
          <View style={styles.row}>
            <View style={{ flex: 7 }}>{hero}</View>
            <View style={{ flex: 5 }}>{overview}</View>
          </View>
          <View style={styles.row}>
            <View style={{ flex: 3 }}>{appointmentTile}</View>
            <View style={{ flex: 3 }}>{cycleTile}</View>
            <View style={{ flex: 6 }}>{quick}</View>
          </View>
          <View style={styles.row}>
            <View style={{ flex: 7 }}>{recordCard}</View>
            <View style={{ flex: 5, gap: 18 }}>{vaccineRow}{modeRow}</View>
          </View>
        </> : <>
          <View style={styles.topBar}>{avatar}{bell}</View>
          {greeting}
          {ask}
          {hero}
          {overview}
          <View style={styles.pair}><View style={{ flex: 1, flexDirection: "column" }}>{appointmentTile}</View><View style={{ flex: 1, flexDirection: "column" }}>{cycleTile}</View></View>
          {quick}
          {recordCard}
          {vaccineRow}
          {modeRow}
        </>}
      </ScrollView>
      <BottomTab navigation={navigation} active="Home" />
    </SafeAreaView>
  );
}

const soft = { shadowColor: "#10231F", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 22, elevation: 2 };
const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124, gap: 12 },
  desktopWidth: { maxWidth: 1160, paddingTop: 34, gap: 18 },
  fill: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  avatarRing: { width: 46, height: 46, borderRadius: 23, padding: 2 },
  avatarInner: { flex: 1, borderRadius: 21, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.primary, letterSpacing: 0.3 },
  circleButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...soft },
  hi: { fontFamily, fontSize: 14, color: colors.textMuted, marginTop: 6 },
  name: { fontFamily, fontSize: 27, fontWeight: "600", letterSpacing: -0.6, color: colors.text },
  nameDesktop: { fontSize: 34, letterSpacing: -1 },
  desktopHead: { flexDirection: "row", alignItems: "flex-end", gap: 24 },
  desktopAsk: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  ask: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4, paddingLeft: 16, paddingRight: 7, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, ...soft },
  askText: { flex: 1, fontFamily, fontSize: 14.5, color: colors.textMuted },
  askGo: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", gap: 18, alignItems: "stretch" },
  pair: { flexDirection: "row", gap: 12, alignItems: "stretch" },

  hero: { borderRadius: 28, padding: 20, minHeight: 178, overflow: "hidden", shadowColor: "#0A2722", shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.22, shadowRadius: 30, elevation: 6 },
  heroDesktop: { flex: 1, minHeight: 236, padding: 26 },
  heroArt: { position: "absolute", right: -10, top: 12 },
  heroArtDesktop: { right: 14, top: 18 },
  heroLoading: { alignItems: "center", justifyContent: "center", paddingVertical: 40, gap: 10 },
  heroLabel: { fontFamily, fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.72)" },
  heroTitle: { fontFamily, fontSize: 22, fontWeight: "600", letterSpacing: -0.4, color: "#FFFFFF", marginTop: 8, paddingRight: 110 },
  heroTime: { fontFamily, fontSize: 46, fontWeight: "600", letterSpacing: -1.5, color: "#FFFFFF", marginTop: 10, lineHeight: 48 },
  heroTimeDesktop: { fontSize: 58, lineHeight: 62 },
  heroText: { paddingRight: 120 },
  heroMed: { fontFamily, fontSize: 16, fontWeight: "600", color: "#FFFFFF", marginTop: 10 },
  heroSub: { fontFamily, fontSize: 13, lineHeight: 18, color: "rgba(255,255,255,0.72)", marginTop: 2 },
  heroNote: { fontFamily, fontSize: 12, fontWeight: "600", color: "#FFE3B0", marginTop: 8 },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 },
  pillWhite: { flexDirection: "row", alignItems: "center", gap: 7, height: 42, paddingHorizontal: 17, borderRadius: 999, backgroundColor: "#FFFFFF" },
  pillWhiteText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#0A2722" },
  pillGlass: { flexDirection: "row", alignItems: "center", height: 42, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)" },
  pillGlassText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#FFFFFF" },

  overview: { borderRadius: 26, padding: 16, ...soft },
  overviewTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 11, paddingRight: 6, height: 30, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.55)" },
  chipText: { fontFamily, fontSize: 12, fontWeight: "500" },
  cols: { flexDirection: "row", marginTop: 14 },
  col: { flex: 1, minWidth: 0, paddingHorizontal: 12 },
  colLine: { borderLeftWidth: 1 },
  colKey: { fontFamily, fontSize: 12, opacity: 0.72 },
  colValue: { fontFamily, fontSize: 23, fontWeight: "600", letterSpacing: -0.6, marginTop: 8 },
  colUnitRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  colUnit: { fontFamily, fontSize: 11.5, opacity: 0.7 },

  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...soft },
  tile: { minHeight: 170 },
  tileHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tileLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  tileBig: { fontFamily, fontSize: 34, fontWeight: "600", letterSpacing: -1, color: colors.text, marginTop: "auto", lineHeight: 38 },
  tileUnit: { fontFamily, fontSize: 13, fontWeight: "500", letterSpacing: 0, color: colors.textMuted },
  tileTitle: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text, marginTop: 6 },
  tileCaption: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted, marginTop: 1 },
  tileAction: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.primary, marginTop: 4 },
  ringSmall: { fontFamily, fontSize: 9, fontWeight: "700", color: colors.textMuted },
  ringNumber: { fontFamily, fontSize: 19, fontWeight: "700", color: colors.text, lineHeight: 22 },

  quick: { paddingTop: 18, paddingBottom: 20 },
  quickRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  quickItem: { flex: 1, alignItems: "center", gap: 8 },
  quickCircle: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  quickLabel: { fontFamily, fontSize: 12.5, fontWeight: "500", color: colors.text },

  record: { minHeight: 206, borderRadius: 26, padding: 18, paddingBottom: 62, overflow: "hidden" },
  recordDesktop: { flex: 1, minHeight: 240, padding: 24 },
  recordTitle: { fontFamily, fontSize: 21, fontWeight: "600", letterSpacing: -0.4, color: "#FFFFFF", marginTop: 8, maxWidth: "60%" },
  recordTitleDesktop: { fontSize: 26 },
  recordCopy: { fontFamily, fontSize: 13, lineHeight: 18, color: "rgba(255,255,255,0.75)", marginTop: 6, maxWidth: "56%" },
  recordArt: { position: "absolute", right: 4, bottom: -8, transform: [{ scale: 1.15 }] },
  recordArtDesktop: { right: 60, bottom: 10, transform: [{ scale: 1.25 }] },
  recordCta: { position: "absolute", left: 18, bottom: 18, fontFamily, fontSize: 13, fontWeight: "600", color: "#FFFFFF" },
  recordArrow: { position: "absolute", right: 14, bottom: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },

  rowCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 26, overflow: "hidden", backgroundColor: colors.surface, ...soft },
  rowIcon: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  rowSub: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted, marginTop: 1 },
  circleSmall: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...soft }
});
