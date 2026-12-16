// Prontuário: summary card on top, shortcuts to each part of the record, the
// doctor tools and one timeline with every kind of record, filtered by type.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import BottomTab from "../components/BottomTab";
import Button from "../components/Button";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { careRoutes } from "../utils/careRecords";
import { useDesktop, desktopPage, desktopContent } from "../utils/responsive";
import { getMonitoredPeople, MONITORED_PERSON_STORAGE_KEY } from "../utils/monitoredPeople";
import { setStoredItem } from "../utils/storage";
import { TIMELINE_KINDS, byMonth, filterTimeline, recordSummary, recordTimeline } from "../utils/recordOverview";

const MONTHS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
// Kinds whose subject is hidden by "Ocultar prévias". The type and date stay.
const PRIVATE_KINDS = ["report", "lab", "symptom"];
const FILTERS = ["all", "report", "lab", "symptom", "vital", "medication", "vaccine", "appointment", "allergy", "cycle"];
const PAGE = 30;
// Short names so three measurements fit side by side on a phone.
const SUMMARY_LABELS = { bloodPressure: "Pressão", heartRate: "Pulso", spo2: "SpO₂", temperature: "Temperatura", weight: "Peso", waist: "Abdômen", glucose: "Glicemia" };

function kindStyle(colors, isDark) {
  const pink = isDark ? "#F4A3C0" : "#C24B72";
  return {
    report: { icon: "file-document-outline", color: colors.primary },
    lab: { icon: "test-tube", color: colors.info },
    symptom: { icon: "notebook-heart-outline", color: colors.alertText },
    medication: { icon: "pill", color: colors.primaryMedium },
    allergy: { icon: "shield-alert-outline", color: colors.danger },
    vaccine: { icon: "needle", color: colors.successText },
    appointment: { icon: "calendar-clock", color: colors.purple },
    vital: { icon: "heart-pulse", color: colors.danger },
    cycle: { icon: "water-outline", color: pink }
  };
}
const TILES = [
  ["Vitals", "heart-pulse", "Sinais vitais", "vital"], ["LabResults", "chart-timeline-variant", "Exames", "lab"],
  ["SymptomDiary", "notebook-heart-outline", "Sintomas", "symptom"], ["Cycle", "water-outline", "Ciclo", "cycle"],
  ["medication", "pill", "Remédios", "medication"], ["allergy", "shield-alert-outline", "Alergias", "allergy"],
  ["vaccine", "needle", "Vacinação", "vaccine"], ["appointment", "calendar-clock", "Consultas", "appointment"]
];
const settled = (result, read) => result.status === "fulfilled" ? read(result.value.data) : null;
const daysLabel = days => days === 0 ? "hoje" : days === 1 ? "amanhã" : `em ${days} dias`;
const weekday = day => WEEKDAYS[new Date(`${day}T12:00:00`).getDay()];

export default function HistoryScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const { user, token } = useAuth();
  const [people, setPeople] = useState(() => getMonitoredPeople(user));
  const [personId, setPersonId] = useState(route.params?.personId || "self");
  const [data, setData] = useState(null);
  const [errors, setErrors] = useState([]);
  const [preferences, setPreferences] = useState({ hideHealthPreviews: true });
  const [savingPreference, setSavingPreference] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [revision, setRevision] = useState(0);
  const kinds = useMemo(() => kindStyle(colors, isDark), [colors, isDark]);

  useEffect(() => {
    if (route.params?.personId) setPersonId(route.params.personId);
    if (route.params?.openMeasurement) navigation.navigate("Vitals", { personId: route.params?.personId || personId });
  }, [route.params?.personId, route.params?.openMeasurement, route.params?.revision]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setData(null); setErrors([]);
    if (!user || !token) { setLoading(false); return; }
    setLoading(true);
    const person = encodeURIComponent(personId);
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    Promise.allSettled([
      api.get("/profile"), api.get(`/history?personId=${person}`), api.get(`/care?personId=${person}`), api.get(`/monitoring/history?personId=${person}`),
      api.get(`/health/labs?personId=${person}`), api.get(`/health/symptoms?personId=${person}`), api.get(`/health/cycle?personId=${person}&today=${day}`), api.get("/shares")
    ]).then(([profile, analyses, care, monitoring, labs, symptoms, cycle, shares]) => {
      if (!active) return;
      if (profile.status === "fulfilled") {
        const loaded = getMonitoredPeople(profile.value.data.user || user, profile.value.data.profile?.relatives || []);
        setPeople(loaded);
        setPreferences(profile.value.data.profile?.settings?.appPreferences || {});
        if (!loaded.some(item => item.id === personId)) { setPersonId("self"); return; }
      }
      const next = {
        analyses: settled(analyses, body => Array.isArray(body) ? body : []),
        care: settled(care, body => Array.isArray(body.records) ? body.records : []),
        vitals: settled(monitoring, body => Array.isArray(body.records) ? body.records : []),
        labs: settled(labs, body => body.records || []), labGroups: settled(labs, body => body.summary?.groups || []),
        symptoms: settled(symptoms, body => body.records || []), symptomTrends: settled(symptoms, body => body.summary?.trends || []),
        cycle: settled(cycle, body => body.records || []),
        activeShares: settled(shares, body => (Array.isArray(body) ? body : []).filter(link => link.active && (link.monitoredPersonId || "self") === personId).length)
      };
      const missing = [["analyses", "relatos"], ["care", "remédios, alergias, vacinas e consultas"], ["vitals", "medições"], ["labs", "exames"], ["symptoms", "sintomas"], ["cycle", "ciclo"]].filter(([key]) => next[key] === null).map(([, label]) => label);
      setErrors(missing);
      setData(next);
      setLimit(PAGE);
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [user, token, personId, revision]));

  const summary = useMemo(() => recordSummary({ care: data?.care || [], vitals: data?.vitals || [] }), [data]);
  const timeline = useMemo(() => recordTimeline({
    analyses: data?.analyses || [], labs: data?.labs || [], labGroups: data?.labGroups || [], symptoms: data?.symptoms || [], symptomTrends: data?.symptomTrends || [],
    care: data?.care || [], vitals: data?.vitals || [], cycle: data?.cycle || [], personId
  }), [data, personId]);
  const hide = preferences.hideHealthPreviews === true;
  // With previews hidden, the search only sees the type, so it can't reveal a hidden subject.
  const searchable = useMemo(() => hide ? timeline.map(item => PRIVATE_KINDS.includes(item.kind) ? { ...item, title: item.hiddenTitle } : item) : timeline, [timeline, hide]);
  const visible = filterTimeline(searchable, filter, query);
  const shown = byMonth(visible.slice(0, limit));
  const counts = useMemo(() => timeline.reduce((total, item) => ({ ...total, [item.kind]: (total[item.kind] || 0) + 1 }), {}), [timeline]);
  const person = people.find(item => item.id === personId);

  async function selectPerson(id) { setData(null); setFilter("all"); setQuery(""); setPersonId(id); await setStoredItem(MONITORED_PERSON_STORAGE_KEY, id); }
  function open(target) { navigation.navigate(target.screen, target.params); }
  function openTile([screen]) {
    if (careRoutes[screen]) navigation.navigate(careRoutes[screen], { section: screen, personId, revision: Date.now() });
    else navigation.navigate(screen, { personId });
  }
  async function toggleHide(value) {
    const before = preferences;
    setPreferences({ ...before, hideHealthPreviews: value }); setSavingPreference(true); setPreferenceError("");
    try {
      const current = await api.get("/profile");
      const settings = current.data.profile?.settings || {};
      await api.put("/profile", { settings: { ...settings, appPreferences: { ...settings.appPreferences, hideHealthPreviews: value } } });
    } catch {
      setPreferences(before); setPreferenceError("Não foi possível salvar. Verifique a conexão e tente de novo.");
    } finally { setSavingPreference(false); }
  }

  const initials = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[styles.content, desktop && desktopContent]} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home")} style={styles.round}><MaterialCommunityIcons name="arrow-left" size={22} color={colors.primary} /></TouchableOpacity>
        <Text style={styles.title} accessibilityRole="header">Prontuário</Text>
        {token ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Atualizar prontuário" onPress={() => setRevision(value => value + 1)} style={styles.round}>{loading ? <ActivityIndicator size="small" color={colors.primary} /> : <MaterialCommunityIcons name="refresh" size={21} color={colors.primary} />}</TouchableOpacity> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people} style={styles.bleed}>
        {people.map(item => { const selected = item.id === personId; return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} key={item.id} onPress={() => selectPerson(item.id)} style={[styles.person, selected && styles.personActive]}>
          <View style={[styles.avatar, selected && styles.avatarActive]}><Text style={[styles.avatarText, selected && styles.onPrimary]}>{item.id === "self" ? initials(user?.name || "Você") : initials(item.name)}</Text></View>
          <Text style={[styles.personName, selected && styles.onPrimary]}>{item.id === "self" ? "Você" : item.name}</Text>
        </TouchableOpacity>; })}
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Profile", { openFamilyForm: true })} style={[styles.person, styles.add]}><MaterialCommunityIcons name="plus" size={18} color={colors.primary} /><Text style={[styles.personName, { color: colors.primary }]}>Familiar</Text></TouchableOpacity>
      </ScrollView>

      {!token ? <View style={styles.card}><Text style={styles.muted}>Entre na sua conta para consultar seu prontuário.</Text><Button title="Entrar" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} /></View> : <>
        <View style={styles.search}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
          <TextInput accessibilityLabel="Buscar no prontuário" value={query} onChangeText={text => { setQuery(text); setLimit(PAGE); }} placeholder="Buscar exame, remédio, sintoma…" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
          {query ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setQuery("")}><MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} /></TouchableOpacity> : null}
        </View>

        {query ? null : <>
          <LinearGradient colors={isDark ? ["#064C40", "#0A6E5D"] : ["#07584F", "#0B8F78"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary}>
            <View style={styles.sumHead}>
              <View style={{ flex: 1 }}><Text style={styles.eyebrow}>Resumo de saúde</Text><Text style={styles.sumTitle}>{personId === "self" ? "O essencial" : `O essencial de ${String(person?.name || "").split(" ")[0]}`}</Text></View>
              <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("DoctorShare", { personId })} style={styles.ghost}><MaterialCommunityIcons name="qrcode" size={16} color="#FFFFFF" /><Text style={styles.ghostText}>Mostrar ao médico</Text></TouchableOpacity>
            </View>
            {!data && loading ? <ActivityIndicator color="#FFFFFF" style={{ paddingVertical: 18 }} /> : summary.empty ? <Text style={styles.sumEmpty}>Seu resumo aparece aqui conforme você registra alergias, remédios, medições e consultas.</Text> : <>
              {summary.allergies.length ? <View style={styles.sumRow}><MaterialCommunityIcons name="alert-octagon-outline" size={20} color="#FFFFFF" /><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Alergias</Text><View style={styles.wrap}>{summary.allergies.map(name => <View key={name} style={styles.allergy}><Text style={styles.allergyText}>{name}</Text></View>)}</View></View></View> : null}
              {summary.medications.length ? <View style={styles.sumRow}><MaterialCommunityIcons name="pill" size={20} color="#FFFFFF" /><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Remédios em uso</Text><Text style={styles.sumValue}>{summary.medications.map(item => [item.name, item.dose].filter(Boolean).join(" ")).join(" · ")}</Text></View></View> : null}
              {summary.vitals.length ? <View style={[styles.sumRow, { flexDirection: "column", alignItems: "stretch", gap: 8 }]}>
                <Text style={styles.sumLabel}>Últimas medições</Text>
                <View style={styles.vitals}>{summary.vitals.map(item => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${item.short}: ${item.value} ${item.unit}`} key={item.id} onPress={() => navigation.navigate("Vitals", { personId, type: item.id })} style={[styles.vital, item.id === "bloodPressure" && { flex: 1.35 }]}>
                  <Text style={styles.vitalLabel} numberOfLines={1}>{SUMMARY_LABELS[item.id] || item.short}</Text>
                  <Text style={styles.vitalValue} numberOfLines={1}>{item.value}</Text>
                  <Text style={styles.vitalDelta} numberOfLines={1}>{item.change ? `${item.change > 0 ? "↑" : "↓"} ${String(Math.abs(item.change)).replace(".", ",")} ${item.unit}` : item.change === 0 ? "igual" : item.previous ? `antes ${item.previous}` : item.unit}</Text>
                </TouchableOpacity>)}</View>
              </View> : null}
              {summary.vaccine ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Vaccination", { section: "vaccine", personId, openRecordId: summary.vaccine.id, revision: Date.now() })} style={styles.sumRow}><MaterialCommunityIcons name="needle" size={20} color="#FFFFFF" /><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Vacina</Text><Text style={styles.sumValue}>{summary.vaccine.name} · {summary.vaccine.label.charAt(0).toLowerCase() + summary.vaccine.label.slice(1)}</Text></View><MaterialCommunityIcons name="chevron-right" size={20} color="rgba(255,255,255,0.8)" /></TouchableOpacity> : null}
              {summary.nextAppointment ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Appointments", { section: "appointment", personId, openRecordId: summary.nextAppointment.id, revision: Date.now() })} style={styles.next}>
                <View style={styles.cal}><Text style={styles.calMonth}>{MONTHS[Number(summary.nextAppointment.date.slice(5, 7)) - 1]}</Text><Text style={styles.calDay}>{Number(summary.nextAppointment.date.slice(8, 10))}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nextTitle} numberOfLines={1}>{summary.nextAppointment.name}{summary.nextAppointment.professional ? ` · ${summary.nextAppointment.professional}` : ""}</Text>
                  <Text style={styles.nextMeta} numberOfLines={2}>{daysLabel(summary.nextAppointment.daysAway)}, {weekday(summary.nextAppointment.date)}{summary.nextAppointment.time ? ` às ${summary.nextAppointment.time}` : ""}{summary.nextAppointment.questions ? ` · ${summary.nextAppointment.questions} ${summary.nextAppointment.questions === 1 ? "pergunta anotada" : "perguntas anotadas"}` : ""}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color="#5E716B" />
              </TouchableOpacity> : null}
            </>}
          </LinearGradient>

          <Text style={styles.section}>Acompanhar</Text>
          <View style={styles.tiles}>{TILES.map(tile => <TouchableOpacity accessibilityRole="button" key={tile[0]} onPress={() => openTile(tile)} style={styles.tile}>
            <View style={[styles.tileIcon, { backgroundColor: `${kinds[tile[3]].color}1F` }]}><MaterialCommunityIcons name={tile[1]} size={23} color={kinds[tile[3]].color} /></View>
            <Text style={styles.tileText} numberOfLines={1} adjustsFontSizeToFit>{tile[2]}</Text>
          </TouchableOpacity>)}</View>

          <Text style={styles.section}>Com seu médico</Text>
          <View style={styles.doctor}>
            <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("ConsultationMode", { personId })} style={styles.docButton}>
              <View style={[styles.tileIcon, { backgroundColor: `${colors.purple}1F` }]}><MaterialCommunityIcons name="stethoscope" size={22} color={colors.purple} /></View>
              <Text style={styles.docTitle}>Modo consulta</Text><Text style={styles.docText}>O que mudou desde a última consulta</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("DoctorShare", { personId })} style={styles.docButton}>
              <View style={[styles.tileIcon, { backgroundColor: `${colors.primary}1F` }]}><MaterialCommunityIcons name="link-variant" size={22} color={colors.primary} /></View>
              <Text style={styles.docTitle}>Compartilhar</Text><Text style={styles.docText}>{data?.activeShares ? `${data.activeShares} ${data.activeShares === 1 ? "link ativo" : "links ativos"} · veja quem abriu` : "Link temporário e quem acessou"}</Text>
            </TouchableOpacity>
          </View>
        </>}

        <View style={styles.sectionRow}>
          <Text style={styles.section}>{query ? "Resultados" : "Linha do tempo"}</Text>
          {!query ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Care", { section: "chart", personId, revision: Date.now() })}><Text style={styles.link}>Gráfico de medições</Text></TouchableOpacity> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.bleed}>
          {FILTERS.filter(kind => kind === "all" || counts[kind] || filter === kind).map(kind => { const selected = filter === kind; return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} key={kind} onPress={() => { setFilter(kind); setLimit(PAGE); }} style={[styles.filter, selected && styles.filterActive]}>
            <Text style={[styles.filterText, selected && styles.filterTextActive]}>{kind === "all" ? "Tudo" : TIMELINE_KINDS[kind].label}</Text>
          </TouchableOpacity>; })}
        </ScrollView>

        {errors.length ? <Text style={styles.error}>Não foi possível carregar {errors.join(", ")}. Toque em atualizar para tentar de novo.</Text> : null}
        {!data && loading ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 24 }} /> : !visible.length ? <View style={[styles.card, { alignItems: "center" }]}>
          <MaterialCommunityIcons name={query ? "text-search" : "timeline-clock-outline"} size={30} color={colors.textMuted} />
          <Text style={[styles.muted, { textAlign: "center" }]}>{query ? `Nada encontrado para "${query}".` : filter === "all" ? "Nada registrado ainda. Use os atalhos acima para começar." : `Nenhum registro de ${TIMELINE_KINDS[filter].label.toLowerCase()}.`}</Text>
        </View> : shown.map(section => <View key={section.title}>
          <Text style={styles.month}>{section.title}</Text>
          <View style={styles.list}>{section.items.map((item, index) => {
            const kind = kinds[item.kind], secret = hide && PRIVATE_KINDS.includes(item.kind);
            return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${secret ? item.hiddenTitle : item.title}, ${item.subtitle}`} key={item.id} onPress={() => open(item.target)} style={[styles.item, index > 0 && styles.divider]}>
              <View style={[styles.itemIcon, { backgroundColor: `${kind.color}1F` }]}><MaterialCommunityIcons name={secret ? "eye-off-outline" : kind.icon} size={20} color={kind.color} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.itemTitle} numberOfLines={1}>{secret ? item.hiddenTitle : item.title}</Text>
                <Text style={styles.itemSub} numberOfLines={1}>{item.subtitle}</Text>
                {item.tag && !secret ? <TouchableOpacity disabled={!item.tag.target} onPress={() => item.tag.target && open(item.tag.target)} style={[styles.tag, toneStyle(item.tag.tone, colors)]}><Text style={[styles.tagText, { color: toneStyle(item.tag.tone, colors).color }]}>{item.tag.text}</Text></TouchableOpacity> : null}
              </View>
              {item.value && !secret ? <View style={styles.valueBox}><Text style={styles.value}>{item.value}</Text>{item.unit ? <Text style={styles.unit}>{item.unit}</Text> : null}</View> : null}
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
            </TouchableOpacity>;
          })}</View>
        </View>)}
        {visible.length > limit ? <TouchableOpacity accessibilityRole="button" onPress={() => setLimit(value => value + PAGE)} style={styles.more}><Text style={styles.link}>Mostrar mais {Math.min(PAGE, visible.length - limit)} registros</Text></TouchableOpacity> : null}

        <View style={[styles.card, styles.privacy]}>
          <MaterialCommunityIcons name="eye-off-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}><Text style={styles.itemTitle}>Ocultar prévias</Text><Text style={styles.itemSub}>Esconde o assunto de relatos, exames e sintomas. O tipo e a data continuam visíveis.</Text>{preferenceError ? <Text style={styles.error}>{preferenceError}</Text> : null}</View>
          <Switch accessibilityLabel="Ocultar prévias" value={hide} disabled={savingPreference} onValueChange={toggleHide} trackColor={{ false: colors.switchOff, true: colors.primaryMedium }} thumbColor="#FFFFFF" />
        </View>
      </>}
    </ScrollView>
    <BottomTab navigation={navigation} active="History" />
  </SafeAreaView>;
}

function toneStyle(tone, colors) {
  const tones = {
    blue: { backgroundColor: `${colors.info}1F`, color: colors.info },
    green: { backgroundColor: colors.successLight, color: colors.successText },
    amber: { backgroundColor: colors.warningLight, color: colors.alertText },
    gray: { backgroundColor: colors.border, color: colors.textMuted }
  };
  return tones[tone] || tones.gray;
}

const shadow = { shadowColor: "#075E52", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 2 };
const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 130 },
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, marginBottom: 6 },
  title: { flex: 1, fontFamily, fontSize: 30, fontWeight: "800", letterSpacing: -0.6, color: colors.text },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...shadow },
  people: { gap: 8, paddingHorizontal: 16, paddingVertical: 4, paddingBottom: 14 },
  person: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: colors.surface, ...shadow },
  personActive: { backgroundColor: colors.primary },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  avatarActive: { backgroundColor: "rgba(255,255,255,0.22)" },
  avatarText: { fontFamily, fontSize: 12, fontWeight: "800", color: colors.primary },
  personName: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  onPrimary: { color: colors.background },
  add: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, backgroundColor: "transparent", paddingLeft: 12, shadowOpacity: 0, elevation: 0 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 18, ...shadow },
  searchInput: { flex: 1, fontFamily, fontSize: 15, color: colors.text, paddingVertical: 9, outlineStyle: "none" },
  summary: { borderRadius: 26, padding: 18, overflow: "hidden" },
  sumHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  eyebrow: { fontFamily, fontSize: 11, fontWeight: "800", letterSpacing: 1.3, textTransform: "uppercase", color: "rgba(255,255,255,0.8)" },
  sumTitle: { fontFamily, fontSize: 20, fontWeight: "800", color: "#FFFFFF", marginTop: 2 },
  ghost: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.16)" },
  ghostText: { fontFamily, fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  sumEmpty: { fontFamily, fontSize: 14, lineHeight: 21, color: "rgba(255,255,255,0.9)", paddingTop: 10, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  sumRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 10, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  sumLabel: { fontFamily, fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.8)" },
  sumValue: { fontFamily, fontSize: 15, fontWeight: "700", color: "#FFFFFF", marginTop: 2, lineHeight: 21 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 5 },
  allergy: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.95)" },
  allergyText: { fontFamily, fontSize: 13, fontWeight: "700", color: "#B42318" },
  vitals: { flexDirection: "row", gap: 8 },
  vital: { flex: 1, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 16, padding: 10 },
  vitalLabel: { fontFamily, fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.85)" },
  vitalValue: { fontFamily, fontSize: 18, fontWeight: "800", color: "#FFFFFF", marginVertical: 1 },
  vitalDelta: { fontFamily, fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.9)" },
  next: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8, backgroundColor: "rgba(255,255,255,0.96)", borderRadius: 18, padding: 12 },
  cal: { width: 44, borderRadius: 12, overflow: "hidden", alignItems: "center", backgroundColor: "#E3F6F0" },
  calMonth: { alignSelf: "stretch", textAlign: "center", fontFamily, fontSize: 10, fontWeight: "800", color: "#FFFFFF", backgroundColor: "#075E52", paddingVertical: 2 },
  calDay: { fontFamily, fontSize: 19, fontWeight: "800", color: "#075E52", paddingVertical: 2 },
  nextTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: "#173D36" },
  nextMeta: { fontFamily, fontSize: 13, color: "#5E716B", marginTop: 1 },
  section: { fontFamily, fontSize: 13, fontWeight: "800", letterSpacing: 1.1, textTransform: "uppercase", color: colors.textMuted, marginTop: 26, marginBottom: 10, marginHorizontal: 4 },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  link: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary, marginHorizontal: 4 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "22.6%", flexGrow: 1, alignItems: "center", gap: 7, backgroundColor: colors.surface, borderRadius: 20, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 4, ...shadow },
  tileIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tileText: { fontFamily, fontSize: 12.5, fontWeight: "700", color: colors.text, textAlign: "center" },
  doctor: { flexDirection: "row", gap: 10 },
  docButton: { flex: 1, gap: 8, backgroundColor: colors.surface, borderRadius: 20, padding: 14, ...shadow },
  docTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  docText: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  filters: { gap: 8, paddingHorizontal: 16, paddingVertical: 2, paddingBottom: 6 },
  filter: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.surface, ...shadow, shadowOpacity: 0.05 },
  filterActive: { backgroundColor: colors.text },
  filterText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.text },
  filterTextActive: { color: colors.background },
  month: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: 14, marginBottom: 8, marginHorizontal: 6 },
  list: { backgroundColor: colors.surface, borderRadius: 22, overflow: "hidden", ...shadow },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  itemIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  itemTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  itemSub: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
  tag: { alignSelf: "flex-start", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, marginTop: 4 },
  tagText: { fontFamily, fontSize: 11.5, fontWeight: "700" },
  valueBox: { alignItems: "flex-end" },
  value: { fontFamily, fontSize: 16, fontWeight: "800", color: colors.text },
  unit: { fontFamily, fontSize: 11, color: colors.textMuted },
  more: { alignItems: "center", paddingVertical: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 10, ...shadow },
  privacy: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 },
  muted: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  error: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.danger, marginVertical: 6 }
});
