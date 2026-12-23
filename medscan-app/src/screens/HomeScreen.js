import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import BottomTab from "../components/BottomTab";
import { GlowBackground, PALETTE, Sparkline } from "../components/IosKit";
import VitalsPanel from "../components/VitalsPanel";
import { PreventiveCard } from "../components/PreventiveParts";
import SimpleRow from "../components/SimpleRow";
import { BmiCard } from "../components/BmiParts";
import { CapsuleArtwork, RecordArtwork } from "../components/HomeArtwork";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop, desktopPage, desktopContent } from "../utils/responsive";
import api from "../api/client";
import { dailyCare, agendaDateLabel } from "../utils/dailyCare";
import { careRoutes, localDate } from "../utils/careRecords";
import { monthYear, preventiveOverview } from "../utils/preventiveExams";
import { kindColors } from "../utils/kindColors";
import { VITAL_TYPES, formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";
import { GROUPS, MAX_CARDS, PANEL_CARDS, PANEL_LOOKS, addCard, moveCard, normalizePanel, panelLook, panelRows, removeCard, replaceCard, toggleVital } from "../utils/homePanel";
import { getStoredItem, setStoredItem } from "../utils/storage";
import { dayAndMonth, daysUntil, greetingFor, inDays, initials, measuredAgo, shortName, sparkValues } from "../utils/homeOverview";

// Last look seen on this device, so the card doesn't change color while the profile loads.
const LOOK_STORAGE_KEY = "medscan.panelLook";
const EMPTY = { status: "loading", records: [], doses: [], vitals: [], cycle: null, body: null };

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

// Edit mode: the card trembles a little, like icons on an iPhone home screen.
function Jiggle({ on, seed, style, children }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let cancelled = false, loop;
    AccessibilityInfo.isReduceMotionEnabled?.().then(reduce => {
      if (cancelled || !on || reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 130 + (seed % 3) * 18, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(value, { toValue: -1, duration: 130 + (seed % 3) * 18, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== "web" })
      ]));
      loop.start();
    }).catch(() => {});
    return () => { cancelled = true; loop?.stop(); value.setValue(0); };
  }, [on, seed, value]);
  const rotate = value.interpolate({ inputRange: [-1, 1], outputRange: ["-1deg", "1deg"] });
  return <Animated.View style={[style, { transform: [{ rotate }] }]}>{children}</Animated.View>;
}

// Card background like the prototype: a soft radial light over a diagonal gradient.
export default function HomeScreen({ navigation }) {
  const { colors, styles, isDark, simple } = useAppTheme(createStyles);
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
  const [custom, setCustom] = useState(null);
  const [editing, setEditing] = useState(false);
  const [picker, setPicker] = useState(null);
  const [panelError, setPanelError] = useState("");
  const [extra, setExtra] = useState({ lab: null, symptom: null });
  const panel = useMemo(() => normalizePanel(custom, user?.sex), [custom, user?.sex]);
  const [seenLook, setSeenLook] = useState(null);
  const look = custom ? panelLook(panel) : panelLook({ look: seenLook });
  const rememberLook = value => { setSeenLook(value); setStoredItem(LOOK_STORAGE_KEY, value).catch(() => {}); };
  useEffect(() => { getStoredItem(LOOK_STORAGE_KEY).then(value => setSeenLook(current => current || value)).catch(() => {}); }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    setNow(new Date());
    if (!token || !user) { setData({ ...EMPTY, status: "guest" }); return () => { active = false; }; }
    const day = localDate(new Date());
    // Relatives with reminders on: their medicines join "Próximo remédio".
    const profileRequest = api.get("/profile").catch(() => null);
    const relativeCare = profileRequest.then(response => {
      const relatives = (response?.data?.profile?.relatives || []).filter(person => person.reminders === true).slice(0, 12);
      return Promise.all(relatives.map(person => api.get(`/care?personId=${encodeURIComponent(person.id)}`).then(result => ({ person, data: result.data })).catch(() => null)));
    }).catch(() => []);
    Promise.all([
      api.get("/care?personId=self", { timeout: 60000 }),
      api.get("/monitoring/history?personId=self").catch(() => ({ data: { records: [] } })),
      api.get(`/health/cycle?personId=self&today=${day}`).catch(() => ({ data: null })),
      profileRequest,
      relativeCare
    ]).then(([care, history, cycle, profile, relatives]) => {
      if (!active) return;
      if (profile?.data?.profile) { const saved = profile.data.profile.homePanel || null; setCustom(saved); rememberLook(panelLook(saved)); }
      if (!Array.isArray(care.data?.records) || !Array.isArray(care.data?.doses)) throw new Error("Invalid agenda");
      const others = relatives.filter(item => Array.isArray(item?.data?.records) && Array.isArray(item?.data?.doses));
      setData({ status: "ready", records: [...care.data.records, ...others.flatMap(item => item.data.records.filter(record => record.kind === "medication"))], doses: [...care.data.doses, ...others.flatMap(item => item.data.doses)],
        people: Object.fromEntries(others.map(item => [item.person.id, item.person.name])),
        body: profile?.data?.user || null,
        vitals: Array.isArray(history.data?.records) ? history.data.records : [], cycle: cycle.data?.summary || null });
    }).catch(() => { if (active) setData({ ...EMPTY, status: "error" }); });
    return () => { active = false; };
  }, [token, user, revision]));

  const ready = data.status === "ready";
  const people = (ready && data.people) || {};
  const care = dailyCare(ready ? data.records : [], ready ? data.doses : [], now, { medicationPeople: ["self", ...Object.keys(people)] });
  const medication = care.medication;
  const medicationPerson = medication ? medication.record.monitoredPersonId || "self" : "self";
  const medicationOwner = medicationPerson !== "self" ? String(people[medicationPerson] || "").trim().split(/\s+/)[0] : "";
  // Counts in the card are about the person whose medicine it shows.
  const own = dailyCare(ready ? data.records : [], ready ? data.doses : [], now);
  const routine = dailyCare(ready ? data.records : [], ready ? data.doses : [], now, { medicationPeople: [medicationPerson] });
  const appointment = care.appointment;
  const vaccine = care.vaccine;
  const cycle = data.cycle?.cycleDay ? data.cycle : null;
  const vitalsShown = panel.vitals.map(id => { const type = vitalType(id); return { type, history: vitalHistory(data.vitals, type) }; });

  // Exams and symptoms are only fetched when their card is in the panel.
  const wantLab = panel.items.includes("lab"), wantSymptom = panel.items.includes("symptom");
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token || !user || (!wantLab && !wantSymptom)) return () => { active = false; };
    Promise.all([
      wantLab ? api.get("/health/labs?personId=self").then(response => response.data?.summary?.groups?.[0] || null).catch(() => null) : null,
      wantSymptom ? api.get("/health/symptoms?personId=self").then(response => response.data?.records || []).catch(() => null) : null
    ]).then(([lab, symptom]) => { if (active) setExtra({ lab, symptom }); });
    return () => { active = false; };
  }, [token, user, wantLab, wantSymptom, revision]));

  // Only the short Início ("Visual simples") shows the preventive exams.
  const [preventiveRecords, setPreventiveRecords] = useState(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!simple || !token || !user) return () => { active = false; };
    api.get("/health/preventive?personId=self").then(response => { if (active) setPreventiveRecords(response.data?.records || []); }).catch(() => {});
    return () => { active = false; };
  }, [simple, token, user, revision]));
  const preventive = useMemo(() => preventiveRecords && data.body ? preventiveOverview({ person: data.body, records: preventiveRecords, today }) : null, [preventiveRecords, data.body, today]);

  const savePanel = next => {
    setCustom(next);
    rememberLook(panelLook(next));
    if (!token) return;
    api.put("/profile", { homePanel: next }).then(() => setPanelError("")).catch(() => setPanelError("Não foi possível salvar o painel. Tente de novo."));
  };

  const openCare = (kind, extra = {}) => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), ...extra });
  const addCare = kind => navigation.navigate(careRoutes[kind], { section: kind, personId: "self", revision: Date.now(), newRecord: Date.now() });
  const needLogin = () => navigation.navigate("Login", { returnToPrevious: true });
  const signedIn = Boolean(token);

  async function markTaken() {
    if (!medication || saving) return;
    setSaving(true);
    try { await api.post(`/care/${medication.record._id}/doses`, { date: medication.date, time: medication.time }); setRevision(value => value + 1); }
    catch (_) { openCare("medication", { agendaDate: medication.date, personId: medicationPerson }); }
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
    <Text style={styles.askText} numberOfLines={1}>{simple ? "Como você está hoje?" : "Como você está se sentindo hoje?"}</Text>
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
      <Text style={styles.heroLabel}>{routine.pendingEarlier ? "Remédios de hoje" : "Próximo remédio"}</Text>
      <Text style={styles.heroTitle}>{routine.pendingEarlier ? "Horários sem confirmação" : "Nenhum horário programado"}</Text>
      <Text style={[styles.heroSub, styles.heroText]}>{routine.pendingEarlier ? "Confira na sua rotina o que já foi tomado." : "Adicione sua receita e o MEDSCAN mostra o próximo horário aqui."}</Text>
      <View style={styles.heroActions}><TouchableOpacity accessibilityRole="button" onPress={() => routine.pendingEarlier ? openCare("medication", { agendaDate: today }) : addCare("medication")} style={styles.pillWhite}>
        <MaterialCommunityIcons name={routine.pendingEarlier ? "calendar-check-outline" : "plus"} size={17} color="#0A2722" /><Text style={styles.pillWhiteText}>{routine.pendingEarlier ? "Ver rotina" : "Adicionar remédio"}</Text></TouchableOpacity></View>
    </>;
    const isToday = medication.date === today;
    return <>
      <Text style={styles.heroLabel}>{[medicationOwner ? `Próximo remédio de ${medicationOwner}` : "Próximo remédio", isToday ? null : agendaDateLabel(medication.date, now).toLowerCase()].filter(Boolean).join(" · ")}</Text>
      <Text style={[styles.heroTime, desktop && styles.heroTimeDesktop]}>{medication.time}</Text>
      <Text style={[styles.heroMed, styles.heroText]} numberOfLines={1}>{medication.record.name}</Text>
      <Text style={[styles.heroSub, styles.heroText]} numberOfLines={1}>{medication.record.dose || "Dose não informada"}</Text>
      {routine.pendingEarlier ? <Text style={styles.heroNote}>{`${routine.pendingEarlier} ${routine.pendingEarlier === 1 ? "horário anterior sem confirmação" : "horários anteriores sem confirmação"}`}</Text> : null}
      <View style={styles.heroActions}>
        {isToday ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={medicationOwner ? `Registrar que ${medicationOwner} tomou ${medication.record.name} das ${medication.time}` : `Registrar que tomei ${medication.record.name} das ${medication.time}`} disabled={saving} onPress={markTaken} style={styles.pillWhite}>
          {saving ? <ActivityIndicator size="small" color="#0A2722" /> : <MaterialCommunityIcons name="check" size={17} color="#0A2722" />}<Text style={styles.pillWhiteText}>{medicationOwner ? "Tomou" : "Tomei"}</Text>
        </TouchableOpacity> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver rotina de remédios" onPress={() => openCare("medication", { agendaDate: medication.date, personId: medicationPerson })} style={styles.pillGlass}>
          <Text style={styles.pillGlassText}>{routine.dosesToday ? `${routine.takenToday} de ${routine.dosesToday} hoje` : "Ver rotina"}</Text>
        </TouchableOpacity>
      </View>
    </>;
  };
  const hero = <View style={[styles.hero, desktop && styles.heroDesktop]}>
    <GlowBackground from={pal.deepB} to={pal.deepA} glow={pal.deepC} />
    <View pointerEvents="none" style={[styles.heroArt, desktop && styles.heroArtDesktop]}><CapsuleArtwork active={focused} size={desktop ? 1.3 : 1} /></View>
    {heroContent()}
  </View>;

  const overview = <VitalsPanel look={look} title="Suas medições" action="Ver todas" onAction={editing ? null : () => navigation.navigate("Vitals")} items={vitalsShown} fill={desktop}
    onOpen={(type, latest) => navigation.navigate("Vitals", latest ? { type: type.id } : { record: type.id })} />;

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

  // ---------- the editable panel ----------
  const smallTile = (key, label, color, icon, onPress, a11y, children) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={[styles.card, styles.tile, styles.fill]}>
    <View style={styles.tileHead}>{badge(icon, color)}<Text style={styles.tileLabel} numberOfLines={1}>{label}</Text></View>
    {children}
  </TouchableOpacity>;
  const gated = fn => () => signedIn ? fn() : needLogin();
  const vaccineTile = smallTile("vaccine", "Vacina", tint.vaccine, "needle", gated(() => openCare("vaccine", vaccine ? { agendaDate: vaccine.date } : {})),
    vaccine ? `Vacina ${vaccine.record.name} ${inDays(daysUntil(vaccine.date, today))}` : "Vacina: ver minha carteira",
    vaccine ? <>
      <Text style={styles.tileBig}>{dayAndMonth(vaccine.date).day}<Text style={styles.tileUnit}> {dayAndMonth(vaccine.date).month}</Text></Text>
      <Text style={styles.tileTitle} numberOfLines={1}>{vaccine.record.name}</Text>
      <Text style={styles.tileCaption} numberOfLines={1}>{inDays(daysUntil(vaccine.date, today))}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Ver carteira</Text></>);
  const medsTile = smallTile("meds", "Remédios hoje", tint.medication, "pill", gated(() => openCare("medication", { agendaDate: today })), own.dosesToday ? `${own.takenToday} de ${own.dosesToday} doses tomadas hoje` : "Remédios: nenhuma dose hoje",
    own.dosesToday ? <>
      <View style={{ marginTop: 12 }}><Ring size={72} stroke={7} progress={own.takenToday / own.dosesToday} color={tint.medication} track={`${tint.medication}26`}>
        <Text style={styles.ringNumber}>{own.takenToday}</Text><Text style={styles.ringSmall}>{`DE ${own.dosesToday}`}</Text></Ring></View>
      <Text style={[styles.tileCaption, { marginTop: "auto", paddingTop: 8 }]} numberOfLines={2}>{medication ? `Próximo às ${medication.time}` : "Tudo certo por hoje"}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Ver rotina</Text></>);
  const labGroup = extra.lab;
  const labTile = smallTile("lab", "Último exame", tint.lab, "test-tube", gated(() => navigation.navigate("LabResults", { personId: "self" })), labGroup ? `Último exame: ${labGroup.name}` : "Exames: ver resultados",
    labGroup ? <>
      <Text style={styles.tileBig} numberOfLines={1} adjustsFontSizeToFit>{String(labGroup.latest.value).replace(".", ",")}<Text style={styles.tileUnit}> {labGroup.unit || ""}</Text></Text>
      <Text style={styles.tileTitle} numberOfLines={1}>{labGroup.name}</Text>
      <Text style={styles.tileCaption} numberOfLines={1}>{labGroup.change == null || labGroup.change === 0 ? "Registrado em " + labGroup.latest.date.split("-").reverse().join("/") : `${labGroup.change > 0 ? "Subiu" : "Caiu"} ${String(Math.abs(labGroup.change)).replace(".", ",")} desde o anterior`}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>{signedIn ? "Ver exames" : "Entrar"}</Text></>);
  const weekAgo = Date.now() - 7 * 86400000;
  const symptoms = extra.symptom || [];
  const recentSymptoms = symptoms.filter(item => Date.parse(item.recordedAt) >= weekAgo);
  const symptomTile = smallTile("symptom", "Sintomas", tint.symptom, "notebook-heart-outline", gated(() => navigation.navigate("SymptomDiary", { personId: "self" })), "Diário de sintomas",
    symptoms.length ? <>
      <Text style={styles.tileBig}>{recentSymptoms.length}<Text style={styles.tileUnit}> {recentSymptoms.length === 1 ? "relato" : "relatos"}</Text></Text>
      <Text style={styles.tileTitle} numberOfLines={1}>Nesta semana</Text>
      <Text style={styles.tileCaption} numberOfLines={1}>{`Último: ${symptoms[0].symptom}`}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Abrir diário</Text></>);
  const allergies = data.records.filter(record => record.kind === "allergy" && !record.archived && (record.monitoredPersonId || "self") === "self" && record.status === "active");
  const allergyTile = smallTile("allergy", "Alergias", tint.allergy, "shield-alert-outline", gated(() => openCare("allergy")), allergies.length ? `${allergies.length} alergias registradas` : "Alergias: nenhuma registrada",
    allergies.length ? <>
      <Text style={styles.tileBig}>{allergies.length}</Text>
      <Text style={styles.tileTitle} numberOfLines={2}>{allergies.slice(0, 3).map(item => item.name).join(", ")}</Text>
    </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Registrar</Text></>);
  const emergencyTile = smallTile("emergency", "Emergência", colors.danger, "card-account-details-star-outline", gated(() => navigation.navigate("EmergencyCard")), "Cartão de emergência",
    <><Text style={[styles.tileBig, { fontSize: 22, lineHeight: 26 }]}>Cartão</Text><Text style={styles.tileTitle}>Dados para socorro</Text><Text style={styles.tileCaption} numberOfLines={2}>Abre sem desbloquear o celular</Text></>);
  const vitalTile = id => {
    const type = vitalType(id), history = vitalHistory(data.vitals, type), latest = history[0];
    return smallTile(`v_${id}`, type.short, isDark ? type.darkColor : type.color, type.icon,
      gated(() => navigation.navigate("Vitals", latest ? { type: id } : { record: id })),
      latest ? `${type.title}: ${formatVital(latest.value, type)} ${type.unit}, ${measuredAgo(latest.time)}` : `${type.title}: sem registro. Registrar`,
      latest ? <>
        <Text style={styles.tileBig} numberOfLines={1} adjustsFontSizeToFit>{formatVital(latest.value, type)}<Text style={styles.tileUnit}> {type.unit}</Text></Text>
        <Sparkline values={sparkValues(history, type.fields[0].key)} color={isDark ? type.darkColor : type.color} />
        <Text style={styles.tileCaption} numberOfLines={1}>{measuredAgo(latest.time)}</Text>
      </> : <><Text style={[styles.tileBig, { color: colors.textMuted }]}>—</Text><Text style={styles.tileAction}>Registrar</Text></>);
  };
  const bmiCard = <BmiCard user={data.body || user} records={data.vitals} signedIn={signedIn} onPress={gated(() => navigation.navigate("Bmi"))} />;
  const cardNode = id => id === "over" ? overview : id === "bmi" ? bmiCard : id === "appointment" ? appointmentTile : id === "cycle" ? cycleTile : id === "vaccine" ? vaccineTile
    : id === "meds" ? medsTile : id === "lab" ? labTile : id === "symptom" ? symptomTile : id === "allergy" ? allergyTile : id === "emergency" ? emergencyTile
    : id.startsWith("v_") ? vitalTile(id.slice(2)) : null;
  const cardTitle = id => id.startsWith("v_") ? vitalType(id.slice(2))?.title : PANEL_CARDS[id]?.title;

  // The default four cards fit in one row on a computer.
  const tight = !editing && panel.items.length === 4 && panel.items.includes("over");
  const frame = (id, index) => {
    const wide = PANEL_CARDS[id]?.wide;
    return <Jiggle key={id} on={editing} seed={index} style={[desktop ? (wide ? styles.dWide : styles.dSmall) : styles.fill, desktop && tight && { flexBasis: wide ? 380 : 172 }, { flexDirection: "column" }]}>
      <View pointerEvents={editing ? "none" : "auto"} style={{ flex: 1, flexDirection: "column" }}>{cardNode(id)}</View>
      {editing ? <>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Trocar ${cardTitle(id)} por outro card`} onPress={() => setPicker({ swap: id })} style={styles.editHit} />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remover ${cardTitle(id)}`} onPress={() => savePanel(removeCard(panel, id))} style={styles.minus}><MaterialCommunityIcons name="minus" size={18} color="#FFFFFF" /></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={wide ? "Escolher medidas" : `Trocar ${cardTitle(id)}`} onPress={() => setPicker(wide ? { vitals: true } : { swap: id })} style={styles.swapBtn}><MaterialCommunityIcons name={wide ? "tune-variant" : "swap-horizontal"} size={16} color={colors.text} /></TouchableOpacity>
      </> : null}
      {editing ? <View style={styles.moveRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Mover ${cardTitle(id)} para antes`} disabled={index === 0} onPress={() => savePanel(moveCard(panel, id, -1))} style={[styles.moveBtn, index === 0 && { opacity: 0.3 }]}><MaterialCommunityIcons name="chevron-left" size={18} color={colors.text} /></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Mover ${cardTitle(id)} para depois`} disabled={index === panel.items.length - 1} onPress={() => savePanel(moveCard(panel, id, 1))} style={[styles.moveBtn, index === panel.items.length - 1 && { opacity: 0.3 }]}><MaterialCommunityIcons name="chevron-right" size={18} color={colors.text} /></TouchableOpacity>
        </View> : null}
    </Jiggle>;
  };
  const canAdd = editing && panel.items.length < MAX_CARDS;
  const addSlot = <TouchableOpacity key="add" accessibilityRole="button" accessibilityLabel="Adicionar card ao painel" onPress={() => setPicker({ add: true })} style={[desktop ? styles.dSmall : styles.fill, styles.addSlot]}>
    <MaterialCommunityIcons name="plus-circle-outline" size={28} color={colors.primary} /><Text style={styles.addText}>Adicionar card</Text>
  </TouchableOpacity>;
  const rows = panelRows(panel.items, editing);
  const panelGrid = desktop
    ? <View style={styles.dWrap}>{panel.items.map((id, index) => frame(id, index))}{canAdd ? addSlot : null}</View>
    : <View style={{ gap: 12 }}>
      {rows.map((row, r) => {
        const last = r === rows.length - 1;
        const fill = row.ids.length === 1 && !row.solo;
        return <View key={row.ids.join("+")} style={styles.pair}>
          {row.ids.map(id => frame(id, panel.items.indexOf(id)))}
          {fill ? (last && canAdd ? addSlot : <View style={styles.fill} />) : null}
        </View>;
      })}
      {canAdd && (!rows.length || rows[rows.length - 1].ids.length === 2 || rows[rows.length - 1].wide) ? <View style={styles.pair}>{addSlot}<View style={styles.fill} /></View> : null}
    </View>;
  const emptyPanel = !panel.items.length && !editing;
  const panelSection = <View style={{ gap: 12 }}>
    <View style={styles.panelHead}>
      <Text accessibilityRole="header" style={styles.panelTitle}>Seu painel</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={editing ? "Concluir edição do painel" : "Editar painel"} onPress={() => signedIn ? setEditing(value => !value) : needLogin()}
        style={[styles.editBtn, editing && { backgroundColor: pal.deepA }]}>
        {editing ? null : <MaterialCommunityIcons name="pencil-outline" size={15} color={colors.primary} />}
        <Text style={[styles.editText, editing && { color: "#FFFFFF" }]}>{editing ? "OK" : "Editar"}</Text>
      </TouchableOpacity>
    </View>
    {editing ? <Text style={styles.panelHint}>Toque num card para trocar. Use as setas para mudar a ordem e o menos para tirar.</Text> : null}
    {editing && panel.items.includes("over") ? <View style={styles.looks} accessibilityRole="radiogroup" accessibilityLabel="Estilo do cartão Suas medições">
      <Text style={styles.looksTitle}>Estilo de Suas medições</Text>
      <View style={styles.looksRow}>{PANEL_LOOKS.map(option => { const on = option.id === look; return <TouchableOpacity key={option.id} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${option.label}: ${option.hint}`} onPress={() => { if (!on) savePanel({ ...panel, look: option.id }); }} style={[styles.look, on && { borderColor: colors.primary }]}>
        <LinearGradient colors={option.id === "focus" ? ["#7BE3C4", "#35B995"] : ["#0E8C70", "#075746"]} style={styles.lookSwatch}>{on ? <MaterialCommunityIcons name="check" size={18} color={option.id === "focus" ? "#05261E" : "#FFFFFF"} /> : null}</LinearGradient>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.lookLabel}>{option.label}</Text><Text style={styles.lookHint}>{option.hint}</Text></View>
      </TouchableOpacity>; })}</View>
      <Text style={styles.lookHint}>Vale também para o Prontuário.</Text>
    </View> : null}
    {panelError ? <Text accessibilityRole="alert" style={styles.panelError}>{panelError}</Text> : null}
    {emptyPanel ? <TouchableOpacity accessibilityRole="button" onPress={() => signedIn ? setEditing(true) : needLogin()} style={[styles.card, { alignItems: "center", gap: 6 }]}>
      <MaterialCommunityIcons name="view-grid-plus-outline" size={28} color={colors.primary} /><Text style={styles.rowTitle}>Seu painel está vazio</Text><Text style={styles.rowSub}>Toque para escolher o que mostrar aqui.</Text>
    </TouchableOpacity> : panelGrid}
    {editing ? <TouchableOpacity accessibilityRole="button" onPress={() => savePanel(normalizePanel(null, user?.sex))} style={{ alignSelf: "center", minHeight: 36, justifyContent: "center" }}>
      <Text style={styles.restore}>Restaurar painel padrão</Text></TouchableOpacity> : null}
  </View>;

  const pickerOpen = Boolean(picker);
  const closePicker = () => setPicker(null);
  const choose = id => {
    if (picker?.swap) savePanel(replaceCard(panel, picker.swap, id)); else savePanel(addCard(panel, id));
    closePicker();
  };
  const pickerGroups = GROUPS.map(group => ({ group, ids: [...Object.keys(PANEL_CARDS), ...VITAL_TYPES.map(type => `v_${type.id}`)].filter(id => id !== picker?.swap && (id.startsWith("v_") ? "Sinais vitais" : PANEL_CARDS[id].group) === group) }));
  const sheet = <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={closePicker}>
    <View style={styles.backdrop}>
      <TouchableOpacity accessibilityLabel="Fechar" activeOpacity={1} style={StyleSheet.absoluteFill} onPress={closePicker} />
      <View style={styles.sheet} accessibilityViewIsModal>
        <View style={styles.grabber} />
        <View style={styles.sheetHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>{picker?.vitals ? "Suas medições" : picker?.swap ? `Trocar ${cardTitle(picker.swap)}` : "Adicionar card"}</Text>
            <Text style={styles.rowSub}>{picker?.vitals ? "Escolha até 3 medidas. Elas aparecem também no Prontuário" : picker?.swap ? "Escolha o que entra no lugar" : "Escolha o que você quer ver na Início"}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={closePicker} style={styles.sheetClose}><MaterialCommunityIcons name="close" size={20} color={colors.textMuted} /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
          {picker?.vitals ? <View style={styles.sheetList}>{VITAL_TYPES.map(type => {
            const on = panel.vitals.includes(type.id), latest = vitalHistory(data.vitals, type)[0], color = isDark ? type.darkColor : type.color;
            return <TouchableOpacity key={type.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => savePanel(toggleVital(panel, type.id))} style={styles.sheetItem}>
              {badge(type.icon, color)}
              <View style={{ flex: 1 }}><Text style={styles.rowTitle}>{type.title}</Text><Text style={styles.rowSub}>{latest ? `${formatVital(latest.value, type)} ${type.unit} · ${measuredAgo(latest.time)}` : "Sem registro ainda"}</Text></View>
              <View style={[styles.sheetAct, !on && { backgroundColor: pal.soft }]}><MaterialCommunityIcons name={on ? "check" : "plus"} size={18} color={on ? "#FFFFFF" : colors.primary} /></View>
            </TouchableOpacity>;
          })}<TouchableOpacity accessibilityRole="button" onPress={closePicker} style={styles.sheetDone}><Text style={styles.sheetDoneText}>Pronto</Text></TouchableOpacity></View>
          : pickerGroups.map(({ group, ids }) => <View key={group}>
            <Text style={styles.sheetGroup}>{group}</Text>
            <View style={styles.sheetList}>{ids.map(id => {
              const has = panel.items.includes(id), vital = id.startsWith("v_") ? vitalType(id.slice(2)) : null, card = PANEL_CARDS[id];
              const color = vital ? (isDark ? vital.darkColor : vital.color) : id === "cycle" ? tint.cycle : id === "vaccine" ? tint.vaccine : id === "appointment" ? tint.appointment : id === "lab" ? tint.lab : id === "symptom" ? tint.symptom : id === "allergy" || id === "emergency" ? colors.danger : colors.primary;
              return <TouchableOpacity key={id} accessibilityRole="button" accessibilityLabel={`${has ? "Já está no painel: " : ""}${cardTitle(id)}`} disabled={has} onPress={() => choose(id)} style={[styles.sheetItem, has && { opacity: 0.5 }]}>
                {badge(vital ? vital.icon : card.icon, color)}
                <View style={{ flex: 1 }}><Text style={styles.rowTitle}>{cardTitle(id)}{id === "cycle" && user?.sex !== "female" ? "  · oculto no seu padrão" : ""}</Text><Text style={styles.rowSub} numberOfLines={2}>{has ? "Já está no painel" : vital ? `${vital.title} · último valor e tendência` : card.hint}</Text></View>
                <View style={[styles.sheetAct, has && { backgroundColor: pal.soft }]}><MaterialCommunityIcons name={has ? "check" : picker?.swap ? "swap-horizontal" : "plus"} size={18} color={has ? colors.primary : "#FFFFFF"} /></View>
              </TouchableOpacity>;
            })}</View>
          </View>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;

  const quickItems = [
    { icon: "file-document-outline", label: "Prontuário", on: true, go: () => navigation.navigate("History") },
    { icon: "card-account-details-star-outline", label: "Emergência", go: () => signedIn ? navigation.navigate("EmergencyCard") : needLogin() },
    { icon: "needle", label: "Vacinas", go: () => signedIn ? openCare("vaccine") : needLogin() },
    { icon: "flask-outline", label: "Exames", go: () => signedIn ? navigation.navigate("ExamFiles", { personId: "self" }) : needLogin() }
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
  const vaccineRow = panel.items.includes("vaccine") ? null : <TouchableOpacity accessibilityRole="button" style={[styles.rowCard, desktop && styles.fill]}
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

  // "Visual simples": only what asks for attention today.
  const lateExams = preventive?.items.filter(item => item.status === "late") || [];
  const pendingCount = lateExams.length + (medication && medication.date === today ? 1 : 0) + (routine.pendingEarlier && !medication ? 1 : 0);
  const simplePage = <>
    <View style={styles.topBar}>{avatar}{bell}</View>
    {greeting}
    {ask}
    <View style={styles.simpleHead}><Text accessibilityRole="header" style={styles.panelTitle}>{pendingCount ? "Precisa de você" : "Seu dia"}</Text>{pendingCount ? <Text style={styles.simpleCount}>{pendingCount} {pendingCount === 1 ? "pendência" : "pendências"}</Text> : null}</View>
    {hero}
    {signedIn ? <>
      {lateExams.slice(0, 2).map(item => <SimpleRow key={item.exam.id} icon={item.exam.icon} color={colors.danger} title={item.exam.name} text={`Venceu em ${monthYear(item.due)}`} urgent onPress={() => navigation.navigate("Preventive", { personId: "self" })} />)}
      {ready ? <SimpleRow icon="calendar-clock" color={tint.appointment} title={appointment ? appointment.name : "Consultas"} text={appointment ? `${dayAndMonth(appointment.date).day} ${dayAndMonth(appointment.date).month}, ${appointment.time} · ${inDays(appointmentDays)}` : "Nenhuma marcada. Toque para agendar"} onPress={() => appointment ? openCare("appointment", { agendaDate: appointment.date }) : addCare("appointment")} /> : null}
      <PreventiveCard overview={preventive} onPress={() => navigation.navigate("Preventive", { personId: "self" })} />
    </> : null}
  </>;

  return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, desktop && desktopContent, desktop && styles.desktopWidth, desktop && simple && { maxWidth: 720 }]}>
        {simple ? simplePage : desktop ? <>
          <View style={styles.desktopHead}>
            <View style={{ flex: 1 }}>{greeting}</View>
            <View style={styles.desktopAsk}>{ask}{bell}</View>
          </View>
          <View style={styles.row}>
            <View style={{ flex: 7 }}>{hero}</View>
            <View style={{ flex: 5 }}>{quick}</View>
          </View>
          {panelSection}
          <View style={styles.row}>
            <View style={{ flex: 7 }}>{recordCard}</View>
            <View style={{ flex: 5, gap: 18 }}>{vaccineRow}{modeRow}</View>
          </View>
        </> : <>
          <View style={styles.topBar}>{avatar}{bell}</View>
          {greeting}
          {ask}
          {hero}
          {panelSection}
          {quick}
          {recordCard}
          {vaccineRow}
          {modeRow}
        </>}
      </ScrollView>
      {sheet}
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
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, paddingHorizontal: 2 },
  simpleHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8, paddingHorizontal: 4 },
  simpleCount: { fontFamily, fontSize: 13, fontWeight: "500", color: colors.textMuted },
  panelTitle: { fontFamily, fontSize: 19, fontWeight: "600", letterSpacing: -0.3, color: colors.text },
  editBtn: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 36, paddingHorizontal: 15, borderRadius: 999, backgroundColor: colors.surface, ...soft },
  editText: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.primary },
  panelHint: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted, paddingHorizontal: 2 },
  panelError: { fontFamily, fontSize: 13, color: colors.danger, paddingHorizontal: 2 },
  restore: { fontFamily, fontSize: 13, color: colors.textMuted, textDecorationLine: "underline" },
  looks: { gap: 8, maxWidth: 560 },
  looksTitle: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text, paddingHorizontal: 2 },
  looksRow: { flexDirection: "row", gap: 10 },
  look: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 20, borderWidth: 2, borderColor: "transparent", backgroundColor: colors.surface },
  lookSwatch: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  lookLabel: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  lookHint: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted, paddingHorizontal: 2 },
  dWrap: { flexDirection: "row", flexWrap: "wrap", gap: 18 },
  dSmall: { flexGrow: 1, flexBasis: 220, maxWidth: 380, minHeight: 170 },
  dWide: { flexGrow: 2, flexBasis: 460 },
  editHit: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 26 },
  minus: { position: "absolute", top: -8, left: -8, width: 28, height: 28, borderRadius: 14, backgroundColor: "#7C8B86", alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  swapBtn: { position: "absolute", top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  moveRow: { flexDirection: "row", justifyContent: "center", gap: 14, paddingTop: 8 },
  moveBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  addSlot: { minHeight: 150, borderRadius: 26, borderWidth: 2, borderStyle: "dashed", borderColor: `${colors.primary}66`, alignItems: "center", justifyContent: "center", gap: 6 },
  addText: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.primary },
  backdrop: { flex: 1, backgroundColor: "rgba(5,15,12,0.45)", justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 560, maxHeight: "84%", backgroundColor: colors.background, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 16, paddingTop: 8 },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 8 },
  sheetHead: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 2, paddingBottom: 6 },
  sheetTitle: { fontFamily, fontSize: 19, fontWeight: "600", color: colors.text },
  sheetClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  sheetGroup: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.textMuted, marginTop: 14, marginBottom: 8, paddingHorizontal: 4 },
  sheetList: { backgroundColor: colors.surface, borderRadius: 20, overflow: "hidden", marginTop: 8, ...soft },
  sheetItem: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  sheetAct: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  sheetDone: { margin: 12, minHeight: 48, borderRadius: 999, backgroundColor: "#0A2722", alignItems: "center", justifyContent: "center" },
  sheetDoneText: { fontFamily, fontSize: 15, fontWeight: "600", color: "#FFFFFF" },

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

  cardTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },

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
