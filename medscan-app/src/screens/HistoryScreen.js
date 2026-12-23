// Prontuário: summary card on top, shortcuts to each part of the record, the
// doctor tools and one timeline with every kind of record, filtered by type.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import BottomTab from "../components/BottomTab";
import { CircleButton, HeroBackground, PALETTE, PageHeader, RoundIcon, SectionTitle, heroShadow, softShadow, switchColors } from "../components/IosKit";
import VitalsPanel from "../components/VitalsPanel";
import { PreventiveCard } from "../components/PreventiveParts";
import SimpleRow from "../components/SimpleRow";
import Button from "../components/Button";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { careRoutes } from "../utils/careRecords";
import { isoDay } from "../utils/healthDates";
import { preventiveOverview } from "../utils/preventiveExams";
import { useDesktop, desktopPage } from "../utils/responsive";
import { vitalHistory, vitalType } from "../utils/vitalTypes";
import { normalizePanel, panelLook } from "../utils/homePanel";
import { getMonitoredPeople, MONITORED_PERSON_STORAGE_KEY } from "../utils/monitoredPeople";
import { setStoredItem } from "../utils/storage";
import { kindColors } from "../utils/kindColors";
import { TIMELINE_KINDS, byMonth, filterTimeline, recordSummary, recordTimeline } from "../utils/recordOverview";

const MONTHS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
// Kinds whose subject is hidden by "Ocultar prévias". The type and date stay.
const PRIVATE_KINDS = ["report", "lab", "symptom"];
const FILTERS = ["all", "report", "lab", "symptom", "vital", "medication", "vaccine", "appointment", "allergy", "cycle"];
const PAGE = 30;
// Short names so three measurements fit side by side on a phone.

function kindStyle(colors, isDark) {
  const palette = kindColors(colors, isDark);
  const icons = { report: "file-document-outline", lab: "test-tube", symptom: "notebook-heart-outline", medication: "pill", allergy: "shield-alert-outline", vaccine: "needle", appointment: "calendar-clock", vital: "heart-pulse", cycle: "water-outline" };
  return Object.fromEntries(Object.entries(icons).map(([kind, icon]) => [kind, { icon, color: palette[kind] }]));
}
const TILES = [
  ["Vitals", "heart-pulse", "Sinais vitais", "vital"], ["ExamFiles", "chart-timeline-variant", "Exames", "lab"],
  ["SymptomDiary", "notebook-heart-outline", "Sintomas", "symptom"], ["Cycle", "water-outline", "Ciclo", "cycle"],
  ["medication", "pill", "Remédios", "medication"], ["allergy", "shield-alert-outline", "Alergias", "allergy"],
  ["vaccine", "needle", "Vacinação", "vaccine"], ["appointment", "calendar-clock", "Consultas", "appointment"]
];
const settled = (result, read) => result.status === "fulfilled" ? read(result.value.data) : null;
const daysLabel = days => days === 0 ? "hoje" : days === 1 ? "amanhã" : `em ${days} dias`;
const weekday = day => WEEKDAYS[new Date(`${day}T12:00:00`).getDay()];

export default function HistoryScreen({ navigation, route }) {
  const { colors, styles, isDark, simple } = useAppTheme(createStyles);
  // "Visual simples" opens a short page; the complete record is one tap away.
  const [complete, setComplete] = useState(false);
  const short = simple && !complete;
  const desktop = useDesktop();
  const { width } = useWindowDimensions();
  const wide = desktop && width >= 1360;
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const rose = isDark ? "#EBA0B8" : "#C0607A";
  const { user, token } = useAuth();
  const [people, setPeople] = useState(() => getMonitoredPeople(user));
  const [personId, setPersonId] = useState(route.params?.personId || "self");
  const [data, setData] = useState(null);
  const [homePanel, setHomePanel] = useState(null);
  const panel = useMemo(() => normalizePanel(homePanel, user?.sex), [homePanel, user?.sex]);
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
      api.get(`/health/labs?personId=${person}`), api.get(`/health/symptoms?personId=${person}`), api.get(`/health/cycle?personId=${person}&today=${day}`), api.get("/shares"), api.get(`/health/preventive?personId=${person}`)
    ]).then(([profile, analyses, care, monitoring, labs, symptoms, cycle, shares, preventive]) => {
      if (!active) return;
      if (profile.status === "fulfilled") {
        const loaded = getMonitoredPeople(profile.value.data.user || user, profile.value.data.profile?.relatives || []);
        setPeople(loaded);
        setHomePanel(profile.value.data.profile?.homePanel || null);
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
        preventive: settled(preventive, body => body.records || []),
        person: settled(profile, body => personId === "self" ? body.user : (body.profile?.relatives || []).find(item => item.id === personId)),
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
  const preventive = useMemo(() => data?.preventive && data.person ? preventiveOverview({ person: data.person, records: data.preventive, today: isoDay() }) : null, [data]);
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
  const firstName = personId === "self" ? (user?.name || "").split(" ")[0] : String(person?.name || "").split(" ")[0];
  const people_ = <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people} style={styles.bleed}>
    {people.map(item => { const selected = item.id === personId; return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} key={item.id} onPress={() => selectPerson(item.id)} style={[styles.person, selected && { backgroundColor: pal.deepA }]}>
      <View style={[styles.avatar, selected && styles.avatarActive]}><Text style={[styles.avatarText, selected && styles.onDark]}>{item.id === "self" ? initials(user?.name || "Você") : initials(item.name)}</Text></View>
      <Text style={[styles.personName, selected && styles.onDark]}>{item.id === "self" ? "Você" : item.name}</Text>
    </TouchableOpacity>; })}
    <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("RelativeForm")} style={[styles.person, styles.add]}><MaterialCommunityIcons name="plus" size={18} color={colors.primary} /><Text style={[styles.personName, { color: colors.primary }]}>Familiar</Text></TouchableOpacity>
  </ScrollView>;

  const hero = <View style={[styles.hero, heroShadow]}>
    <HeroBackground pal={pal} />
    <View style={styles.heroHead}>
      <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.heroLabel}>Resumo de saúde</Text><Text style={styles.heroTitle}>{personId === "self" ? "O essencial" : `O essencial de ${firstName}`}</Text></View>
      {loading && data ? <ActivityIndicator color="#FFFFFF" /> : null}
    </View>
    {!data && loading ? <ActivityIndicator color="#FFFFFF" style={{ paddingVertical: 18 }} /> : summary.empty ? <Text style={styles.sumEmpty}>Seu resumo aparece aqui conforme você registra alergias, remédios, medições e consultas.</Text> : <>
      {summary.allergies.length ? <View style={styles.sumRow}><View style={styles.sumIcon}><MaterialCommunityIcons name="alert-octagon-outline" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Alergias</Text><View style={styles.wrap}>{summary.allergies.map(name => <View key={name} style={styles.allergy}><Text style={styles.allergyText}>{name}</Text></View>)}</View></View></View> : null}
      {summary.medications.length ? <View style={styles.sumRow}><View style={styles.sumIcon}><MaterialCommunityIcons name="pill" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Remédios em uso</Text><Text style={styles.sumValue}>{summary.medications.map(item => [item.name, item.dose].filter(Boolean).join(" ")).join(" · ")}</Text></View></View> : null}
      {summary.vaccine ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Vaccination", { section: "vaccine", personId, openRecordId: summary.vaccine.id, revision: Date.now() })} style={styles.sumRow}><View style={styles.sumIcon}><MaterialCommunityIcons name="needle" size={18} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.sumLabel}>Vacina</Text><Text style={styles.sumValue}>{summary.vaccine.name} · {summary.vaccine.label.charAt(0).toLowerCase() + summary.vaccine.label.slice(1)}</Text></View><MaterialCommunityIcons name="chevron-right" size={20} color="rgba(255,255,255,0.7)" /></TouchableOpacity> : null}
    </>}
    <View style={styles.heroActions}>
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("DoctorShare", { personId })} style={styles.pillWhite}><MaterialCommunityIcons name="qrcode" size={17} color="#0A2722" /><Text style={styles.pillWhiteText}>Mostrar ao médico</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cartão de emergência" onPress={() => navigation.navigate("EmergencyCard", { personId })} style={styles.glassCircle}><MaterialCommunityIcons name="card-account-details-star-outline" size={19} color="#FFFFFF" /></TouchableOpacity>
    </View>
  </View>;

  // Same look as Início. For the person's own record, the same measurements too.
  const vitalIds = personId === "self" ? panel.vitals : summary.vitals.map(item => item.id);
  const vitalsCard = summary.vitals.length ? <VitalsPanel key={personId} look={panelLook(panel)} title="Últimas medições" action="Ver gráfico" onAction={() => navigation.navigate("Care", { section: "chart", personId, revision: Date.now() })}
    items={vitalIds.map(id => { const type = vitalType(id); return { type, history: vitalHistory(data?.vitals || [], type) }; })}
    onOpen={(type, latest) => navigation.navigate("Vitals", { personId, ...(latest ? { type: type.id } : { record: type.id }) })} /> : null;

  const next = summary.nextAppointment;
  const apptCard = next ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Appointments", { section: "appointment", personId, openRecordId: next.id, revision: Date.now() })} style={[styles.card, styles.appt]}>
    <LinearGradient colors={[pal.mintA, pal.mintB]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={styles.cal}><Text style={[styles.calMonth, { color: rose }]}>{MONTHS[Number(next.date.slice(5, 7)) - 1]}</Text><Text style={[styles.calDay, { color: pal.mintInk }]}>{Number(next.date.slice(8, 10))}</Text></LinearGradient>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.itemTitle} numberOfLines={2}>{next.name}{next.professional ? ` · ${next.professional}` : ""}</Text>
      <Text style={styles.itemSub} numberOfLines={2}>{daysLabel(next.daysAway)}, {weekday(next.date)}{next.time ? ` às ${next.time}` : ""}{next.questions ? ` · ${next.questions} ${next.questions === 1 ? "pergunta anotada" : "perguntas anotadas"}` : ""}</Text>
    </View>
    <View style={styles.circ}><MaterialCommunityIcons name="chevron-right" size={18} color={colors.text} /></View>
  </TouchableOpacity> : null;

  const tiles = <View style={[styles.card, styles.tiles]}>{TILES.map(tile => <TouchableOpacity accessibilityRole="button" key={tile[0]} onPress={() => openTile(tile)} style={styles.tile}>
    <RoundIcon name={tile[1]} color={kinds[tile[3]].color} size={56} iconSize={24} />
    <Text style={styles.tileText} numberOfLines={1} adjustsFontSizeToFit>{tile[2]}</Text>
  </TouchableOpacity>)}</View>;

  const doctorCard = (icon, color, title, text, action, onPress) => <TouchableOpacity accessibilityRole="button" onPress={onPress} style={[styles.card, styles.docCard]}>
    <RoundIcon name={icon} color={color} size={44} iconSize={21} />
    <Text style={styles.docTitle}>{title}</Text><Text style={styles.docText}>{text}</Text>
    <View style={styles.docGo}><Text style={styles.docAction}>{action}</Text><View style={[styles.goDark, { backgroundColor: pal.deepA }]}><MaterialCommunityIcons name="arrow-right" size={16} color="#FFFFFF" /></View></View>
  </TouchableOpacity>;
  const doctor = <View style={styles.pair}>
    {doctorCard("stethoscope", colors.purple, "Modo consulta", "O que mudou desde a última consulta", "Abrir", () => navigation.navigate("ConsultationMode", { personId }))}
    {doctorCard("link-variant", colors.primary, "Compartilhar", data?.activeShares ? `${data.activeShares} ${data.activeShares === 1 ? "link ativo" : "links ativos"} · veja quem abriu` : "Link temporário e quem acessou", "Gerenciar", () => navigation.navigate("DoctorShare", { personId }))}
  </View>;

  const timelineBlock = <>
    <SectionTitle title={query ? "Resultados" : "Linha do tempo"} action={query ? null : "Gráfico"} onAction={() => navigation.navigate("Care", { section: "chart", personId, revision: Date.now() })} colors={colors} first={wide} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={wide ? null : styles.bleed}>
      {FILTERS.filter(kind => kind === "all" || counts[kind] || filter === kind).map(kind => { const selected = filter === kind; return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} key={kind} onPress={() => { setFilter(kind); setLimit(PAGE); }} style={[styles.filter, selected && { backgroundColor: pal.deepA }]}>
        <Text style={[styles.filterText, selected && styles.onDark]}>{kind === "all" ? "Tudo" : TIMELINE_KINDS[kind].label}</Text>
      </TouchableOpacity>; })}
    </ScrollView>
    {errors.length ? <Text style={styles.error}>Não foi possível carregar {errors.join(", ")}. Toque em atualizar para tentar de novo.</Text> : null}
    {!data && loading ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 24 }} /> : !visible.length ? <View style={[styles.card, { alignItems: "center", gap: 10 }]}>
      <MaterialCommunityIcons name={query ? "text-search" : "timeline-clock-outline"} size={30} color={colors.textMuted} />
      <Text style={[styles.muted, { textAlign: "center" }]}>{query ? `Nada encontrado para "${query}".` : filter === "all" ? "Nada registrado ainda. Use os atalhos acima para começar." : `Nenhum registro de ${TIMELINE_KINDS[filter].label.toLowerCase()}.`}</Text>
    </View> : shown.map(section => <View key={section.title}>
      <Text style={styles.month}>{section.title}</Text>
      <View style={styles.list}>{section.items.map((item, index) => {
        const kind = kinds[item.kind], secret = hide && PRIVATE_KINDS.includes(item.kind);
        return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${secret ? item.hiddenTitle : item.title}, ${item.subtitle}`} key={item.id} onPress={() => open(item.target)} style={styles.item}>
          {index > 0 ? <View style={styles.divider} /> : null}
          <RoundIcon name={secret ? "eye-off-outline" : kind.icon} color={kind.color} size={42} iconSize={20} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.itemTitle} numberOfLines={2}>{secret ? item.hiddenTitle : item.title}</Text>
            <Text style={styles.itemSub} numberOfLines={1}>{item.subtitle}</Text>
            {item.tag && !secret ? <TouchableOpacity disabled={!item.tag.target} onPress={() => item.tag.target && open(item.tag.target)} style={[styles.tag, toneStyle(item.tag.tone, colors)]}><Text style={[styles.tagText, { color: toneStyle(item.tag.tone, colors).color }]}>{item.tag.text}</Text></TouchableOpacity> : null}
          </View>
          {item.value && !secret ? <View style={styles.valueBox}><Text style={styles.value}>{item.value}</Text>{item.unit ? <Text style={styles.unit}>{item.unit}</Text> : null}</View> : null}
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} />
        </TouchableOpacity>;
      })}</View>
    </View>)}
    {visible.length > limit ? <TouchableOpacity accessibilityRole="button" onPress={() => setLimit(value => value + PAGE)} style={styles.more}><Text style={styles.link}>Mostrar mais {Math.min(PAGE, visible.length - limit)} registros</Text></TouchableOpacity> : null}
    <View style={[styles.list, styles.privacy]}>
      <RoundIcon name="eye-off-outline" color={colors.textMuted} size={42} iconSize={20} />
      <View style={{ flex: 1 }}><Text style={styles.itemTitle}>Ocultar prévias</Text><Text style={styles.itemSub}>Esconde o assunto de relatos, exames e sintomas. O tipo e a data continuam visíveis.</Text>{preferenceError ? <Text style={styles.error}>{preferenceError}</Text> : null}</View>
      <Switch accessibilityLabel="Ocultar prévias" value={hide} disabled={savingPreference} onValueChange={toggleHide} {...switchColors(colors)} />
    </View>
  </>;

  const preventiveCard = <PreventiveCard overview={preventive} onPress={() => navigation.navigate("Preventive", { personId })} />;

  const active = kind => (data?.care || []).filter(item => item.kind === kind && !item.archived);
  const simplePage = <>
    <SimpleRow icon="flask-outline" color={kinds.lab.color} title="Exames" text="Resultados e arquivos" onPress={() => navigation.navigate("ExamFiles", { personId })} />
    <SimpleRow icon="pill" color={kinds.medication.color} title="Remédios" text={summary.medications.length ? `${summary.medications.length} em uso` : "Nenhum em uso"} onPress={() => openTile(["medication"])} />
    <SimpleRow icon="calendar-clock" color={kinds.appointment.color} title="Consultas" text={next ? `Próxima ${daysLabel(next.daysAway)}` : "Nenhuma marcada"} onPress={() => openTile(["appointment"])} />
    <SimpleRow icon="needle" color={kinds.vaccine.color} title="Vacinas" text={summary.vaccine ? `${summary.vaccine.name}: ${summary.vaccine.label.toLowerCase()}` : active("vaccine").length ? "Sua carteira" : "Nenhuma registrada"} onPress={() => openTile(["vaccine"])} />
    <SectionTitle title="Para mostrar" colors={colors} />
    <SimpleRow icon="stethoscope" color={colors.primary} title="Mostrar ao médico" text="Link que você controla" onPress={() => navigation.navigate("DoctorShare", { personId })} />
    <SimpleRow icon="card-account-details-star-outline" color={colors.danger} title="Cartão de emergência" text="Alergias e contatos" onPress={() => navigation.navigate("EmergencyCard", { personId })} />
    <SectionTitle title="Exames preventivos" colors={colors} />
    {preventiveCard}
  </>;
  const switchPage = simple ? <TouchableOpacity accessibilityRole="button" onPress={() => { setComplete(short); setQuery(""); }} style={styles.switchPage}>
    <MaterialCommunityIcons name={short ? "unfold-more-horizontal" : "arrow-left"} size={20} color={colors.primary} /><Text style={styles.link}>{short ? "Ver prontuário completo" : "Voltar ao prontuário simples"}</Text>
  </TouchableOpacity> : null;

  const overview = <>
    {hero}
    {vitalsCard}
    {apptCard}
    <SectionTitle title="Acompanhar" colors={colors} />
    {tiles}
    <SectionTitle title="Com seu médico" colors={colors} />
    {doctor}
    <SectionTitle title="Exames preventivos" colors={colors} />
    {preventiveCard}
  </>;

  return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[styles.content, desktop && styles.contentDesktop, wide && styles.contentWide]} keyboardShouldPersistTaps="handled">
      <PageHeader eyebrow={personId === "self" ? user?.name || "Seu histórico" : person?.name} title="Prontuário" colors={colors} desktop={desktop} right={<>
        {token ? <CircleButton icon="qrcode" label="Mostrar ao médico" onPress={() => navigation.navigate("DoctorShare", { personId })} colors={colors} /> : null}
        <CircleButton label="Atualizar prontuário" onPress={() => setRevision(value => value + 1)} colors={colors}>{loading ? <ActivityIndicator size="small" color={colors.primary} /> : <MaterialCommunityIcons name="refresh" size={21} color={colors.text} />}</CircleButton>
      </>} />
      {token && people.length > 1 ? people_ : null}

      {!token ? <View style={[styles.card, { gap: 12 }]}><Text style={styles.muted}>Entre na sua conta para consultar seu prontuário.</Text><Button title="Entrar" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} /></View> : short ? <>{errors.length ? <Text style={styles.error}>Não foi possível carregar {errors.join(", ")}. Toque em atualizar para tentar de novo.</Text> : null}{!data ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: 24 }} /> : simplePage}{switchPage}</> : <>
        {switchPage}
        <View style={[styles.search, wide && { maxWidth: 440 }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
          <TextInput accessibilityLabel="Buscar no prontuário" value={query} onChangeText={text => { setQuery(text); setLimit(PAGE); }} placeholder="Buscar exames, remédios, sintomas…" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
          {query ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setQuery("")}><MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} /></TouchableOpacity> : null}
        </View>
        {wide && !query ? <View style={styles.columns}>
          <View style={[styles.column, { flex: 3 }]}>{overview}</View>
          <View style={[styles.column, { flex: 2 }]}>{timelineBlock}</View>
        </View> : <>
          {query ? null : overview}
          {timelineBlock}
        </>}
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

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124, gap: 12 },
  contentDesktop: { maxWidth: 780, paddingTop: 34, paddingHorizontal: 32, paddingBottom: 48 },
  contentWide: { maxWidth: 1160 },
  columns: { flexDirection: "row", gap: 22, alignItems: "flex-start" },
  column: { gap: 12, minWidth: 0 },
  bleed: { marginHorizontal: -18, flexGrow: 0 },
  people: { gap: 8, paddingHorizontal: 18, paddingVertical: 4 },
  person: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: colors.surface, ...softShadow },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  avatarActive: { backgroundColor: "rgba(255,255,255,0.18)" },
  avatarText: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.primary },
  personName: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  onDark: { color: "#FFFFFF" },
  add: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, backgroundColor: "transparent", paddingLeft: 12, shadowOpacity: 0, elevation: 0 },
  search: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 14, height: 46, ...softShadow },
  searchInput: { flex: 1, fontFamily, fontSize: 15, color: colors.text, paddingVertical: 9, outlineStyle: "none" },

  hero: { borderRadius: 28, padding: 20, overflow: "hidden" },
  heroHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  heroLabel: { fontFamily, fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.72)" },
  heroTitle: { fontFamily, fontSize: 24, fontWeight: "600", letterSpacing: -0.5, color: "#FFFFFF", marginTop: 4 },
  sumEmpty: { fontFamily, fontSize: 14, lineHeight: 21, color: "rgba(255,255,255,0.85)", paddingTop: 12, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  sumRow: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 12, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  sumIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.13)", alignItems: "center", justifyContent: "center" },
  sumLabel: { fontFamily, fontSize: 12, color: "rgba(255,255,255,0.66)" },
  sumValue: { fontFamily, fontSize: 14.5, fontWeight: "600", color: "#FFFFFF", marginTop: 2, lineHeight: 20 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  allergy: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.95)" },
  allergyText: { fontFamily, fontSize: 12.5, fontWeight: "600", color: "#8E2A31" },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  pillWhite: { flexDirection: "row", alignItems: "center", gap: 7, height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#FFFFFF" },
  pillWhiteText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#0A2722" },
  pillGlass: { flexDirection: "row", alignItems: "center", gap: 7, height: 40, paddingHorizontal: 15, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)" },
  pillGlassText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  glassCircle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.13)" },


  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...softShadow },
  appt: { flexDirection: "row", alignItems: "center", gap: 14 },
  cal: { width: 56, height: 60, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  calMonth: { fontFamily, fontSize: 10.5, fontWeight: "700", letterSpacing: 1 },
  calDay: { fontFamily, fontSize: 23, fontWeight: "700", lineHeight: 26, marginTop: 1 },
  circ: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },

  tiles: { flexDirection: "row", flexWrap: "wrap", rowGap: 16, paddingVertical: 18 },
  tile: { width: "25%", alignItems: "center", gap: 8, paddingHorizontal: 2 },
  tileText: { fontFamily, fontSize: 12, fontWeight: "500", color: colors.text, textAlign: "center" },
  pair: { flexDirection: "row", gap: 12, alignItems: "stretch" },
  docCard: { flex: 1, gap: 8, minHeight: 156 },
  docTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text, marginTop: 2 },
  docText: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted },
  docGo: { marginTop: "auto", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  docAction: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.primary },
  goDark: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },

  filters: { gap: 8, paddingHorizontal: 18, paddingVertical: 4 },
  filter: { height: 36, justifyContent: "center", paddingHorizontal: 15, borderRadius: 999, backgroundColor: colors.surface, ...softShadow },
  filterText: { fontFamily, fontSize: 13.5, fontWeight: "600", color: colors.textMuted },
  month: { fontFamily, fontSize: 12.5, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", color: colors.textMuted, marginTop: 10, marginBottom: 8, marginHorizontal: 6 },
  list: { backgroundColor: colors.surface, borderRadius: 22, overflow: "hidden", ...softShadow },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 66 },
  divider: { position: "absolute", top: 0, left: 70, right: 0, height: 1, backgroundColor: colors.border },
  itemTitle: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text, lineHeight: 19 },
  itemSub: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted, marginTop: 1 },
  tag: { alignSelf: "flex-start", paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, marginTop: 5 },
  tagText: { fontFamily, fontSize: 11, fontWeight: "600" },
  valueBox: { alignItems: "flex-end" },
  value: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  unit: { fontFamily, fontSize: 11, color: colors.textMuted },
  more: { alignItems: "center", paddingVertical: 14 },
  link: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.primary },
  privacy: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, marginTop: 6 },
  switchPage: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 999, backgroundColor: colors.primaryLight },
  muted: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  error: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.danger, marginVertical: 6 }
});
