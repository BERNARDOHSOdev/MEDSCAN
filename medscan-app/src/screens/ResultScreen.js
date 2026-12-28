import Columns from "../components/Columns";
import { useAppTheme } from "../context/ThemeContext";
import { useDesktop, useWide, desktopPage, desktopWide } from "../utils/responsive";
import React, { useEffect, useState, useRef } from "react";
import { Image, Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import BottomTab from "../components/BottomTab";
import Button from "../components/Button";
import CaseTimeline from "../components/CaseTimeline";
import { getCaseVersions, timelineDate } from "../utils/caseTimeline";
import Header from "../components/Header";
import { CircleButton, GlowBackground, HeroBackground, PALETTE, PageHeader, RoundIcon, heroShadow, softShadow } from "../components/IosKit";
import MedicalNotice from "../components/MedicalNotice";
import { EmergencyCard, emergencyReminder } from "../components/AnswerCard";
import api, { API_ORIGIN } from "../api/client";
import { fontFamily } from "../constants/theme";

import { useAuth } from "../context/AuthContext";
import { reportedLines, riskText, splitLead, textLines } from "../utils/answerText";

function Items({ items, alert }) {
  const { colors, styles } = useAppTheme(createStyles);
  return items.map((item, index) => {
    const { lead, text } = splitLead(item);
    return <View key={index} style={styles.listItem}>
      <View style={[styles.dot, alert && { backgroundColor: colors.alertText }]} />
      <Text selectable style={styles.listCopy}>{lead ? <Text style={styles.lead}>{lead}: </Text> : null}{text}</Text>
    </View>;
  });
}

function Section({ title, icon, text, items, alert, children }) {
  const { colors, styles } = useAppTheme(createStyles);
  const list = (items || []).filter(Boolean);
  if (!text && !list.length && !children) return null;
  const tone = alert ? colors.alertText : colors.primary;
  return (
    <View style={[styles.card, alert && styles.alertCard]}>
      <View style={styles.sectionHeading}>
        <RoundIcon name={icon} color={tone} size={36} iconSize={18} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      </View>
      {text ? <Text selectable style={styles.copy}>{text}</Text> : null}
      <Items items={list} alert={alert} />
      {children}
    </View>
  );
}

export default function ResultScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop(), wide = useWide();
  const scrollRef = useRef(null);
  const analysis = route.params?.analysis;
  const { user, token } = useAuth();
  const [protectedImage, setProtectedImage] = useState(null);
  const [attachmentError, setAttachmentError] = useState("");
  const attachmentPath = /^\/uploads\/[a-zA-Z0-9-]+\.(?:png|jpg|jpeg|webp)$/i.test(analysis?.imageUrl || "") ? analysis.imageUrl : null;
  useEffect(() => {
    setAttachmentError("");
    if (Platform.OS !== "web" || !attachmentPath || !token) { setProtectedImage(null); return; }
    let active = true, objectUrl;
    setProtectedImage(null);
    api.get(`${API_ORIGIN}${attachmentPath}`, { responseType: "blob" }).then(({ data }) => {
      if (active) { objectUrl = URL.createObjectURL(data); setProtectedImage(objectUrl); }
    }).catch(() => { if (active) setAttachmentError("O anexo não está disponível. Isso pode acontecer depois que o serviço é reiniciado; a orientação desta análise continua salva."); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [attachmentPath, token]);
  const [versions, setVersions] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const [timelineRevision, setTimelineRevision] = useState(0);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [analysis?._id]);
  useEffect(() => {
    let active = true;
    setVersions(getCaseVersions(analysis, route.params?.caseVersions));
    setTimelineError(""); setTimelineLoading(Boolean(analysis?._id));
    if (analysis?._id) api.get(`/history?personId=${encodeURIComponent(analysis.monitoredPersonId || "self")}`).then(({ data }) => {
      if (!active) return;
      if (!Array.isArray(data)) throw new Error("Histórico inválido");
      setVersions(current => getCaseVersions(analysis, [...current, ...data]));
    }).catch(() => { if (active) setTimelineError("Não foi possível buscar todos os registros. Exibindo os que já estão disponíveis."); })
      .finally(() => { if (active) setTimelineLoading(false); });
    return () => { active = false; };
  }, [analysis?._id, timelineRevision]);
  if (!analysis) return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]}><View style={styles.empty}>
      <Header title="Nenhuma análise selecionada" showBell={false} />
      <Button title="Descrever sintomas" onPress={() => navigation.navigate("Analyze")} />
    </View></SafeAreaView>
  );
  const result = analysis.result || analysis;
  const report = result.report || {};
  const source = result.source || "";
  const isLocal = source.startsWith("local-fallback") || String(analysis._id || "").startsWith("mock");
  const risk = analysis.riskLevel || result.riskLevel || "Indeterminado";
  const urgent = !isLocal && risk === "Alto";
  const imageUri = route.params?.imageUri || (attachmentPath ? (Platform.OS === "web" ? protectedImage : `${API_ORIGIN}${attachmentPath}`) : null);
  const imageSource = imageUri ? { uri: imageUri, ...(Platform.OS !== "web" && !route.params?.imageUri && token ? { headers: { Authorization: `Bearer ${token}` } } : {}) } : null;
  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("History");
  const saved = Boolean(analysis._id) && !isLocal;
  const newFormat = Array.isArray(report.prevention);
  const isAttachment = Boolean(analysis.imageUrl) || (analysis.type && analysis.type !== "symptoms");
  const details = result.details || analysis.details;
  const reminder = result.emergency ? "" : emergencyReminder(result.emergencyNotice);
  const prevention = (report.prevention || []).filter(Boolean);
  // Back to the same conversation, or a conversation that goes on from this record.
  function continueChat() {
    if (route.params?.fromChat && route.params.fromChat === String(analysis._id) && navigation.canGoBack()) return navigation.goBack();
    navigation.navigate("Analyze", { resume: analysis, monitoredPersonId: analysis.monitoredPersonId || "self" });
  }
  // The same blocks in one column on the phone and in two on a computer.
  const alerts = <>
    <Section title={result.emergency ? "Sinais encontrados no relato" : "Procure atendimento se aparecer"} icon="alert-outline" items={report.redFlags} alert />
  </>;
  const summaryButton = <>
    <Button title="Resumo para levar à consulta" icon="file-document-outline" variant="outline" onPress={() => navigation.navigate("ConsultationSummary", { analysisId: analysis._id, personId: analysis.monitoredPersonId || "self" })} />
  </>;
  const timeline = <>
    <CaseTimeline key={String(analysis._id)} versions={versions} selectedId={analysis._id} loading={timelineLoading} error={timelineError} onRetry={() => setTimelineRevision(value => value + 1)} onSelect={version => navigation.setParams({ analysis: version, caseVersions: versions, imageUri: null })} />
  </>;
  const told = <>
    <Section title="O que você contou" icon="message-text-outline" text={reportedLines(analysis).join("\n")} />
  </>;
  const attachment = <>
    {imageSource ? <Image accessibilityLabel="Imagem enviada para análise" source={imageSource} style={styles.image} resizeMode="contain" onError={() => setAttachmentError("O anexo não está disponível. Isso pode acontecer depois que o serviço é reiniciado; a orientação desta análise continua salva.")} /> : null}
    {attachmentError && !route.params?.imageUri ? <Text accessibilityRole="alert" style={styles.formError}>{attachmentError}</Text> : null}
  </>;
  // The answer itself, then why it happens, how to ease it and when to be seen.
  const reading = <>
    {report.summary || details ? <View style={styles.card}>
      {report.summary ? <Text selectable style={styles.answer}>{report.summary}</Text> : null}
      {details ? <Text selectable style={[styles.copy, report.summary && { marginTop: 10 }]}>{details}</Text> : null}
    </View> : null}
    <Section title="Observações da imagem" icon="image-outline" text={result.visualFindings} />
    {isAttachment || !newFormat ? <Section title="Pontos relevantes" icon="clipboard-check-outline" items={report.relevantFindings} /> : null}
    <Section title="Por que isso pode acontecer" icon="lightbulb-outline" items={report.possibleExplanations} />
    <Section title={newFormat && !isAttachment ? "O que fazer para aliviar" : "O que fazer agora"} icon="hand-heart-outline" items={report.nextSteps}>
      {prevention.length ? <View style={styles.inner}>
        <View style={styles.sectionHeading}><RoundIcon name="shield-check-outline" color={colors.primary} size={36} iconSize={18} /><Text accessibilityRole="header" style={styles.sectionTitle}>Para não voltar</Text></View>
        <Items items={prevention} />
      </View> : null}
    </Section>
  </>;
  const seek = <>
    {textLines(report.whenToSeekCare).some(line => splitLead(line).lead)
      ? <Section title="Quando buscar avaliação" icon="hospital-building" items={textLines(report.whenToSeekCare)} />
      : <Section title="Quando buscar avaliação" icon="hospital-building" text={report.whenToSeekCare} />}
  </>;
  const talk = saved ? <Button title={(report.questionsForClinician || []).length && !analysis.parentAnalysisId ? "Continuar a conversa" : "Contar o que mudou"} icon="message-text-outline" onPress={continueChat} /> : null;
  const limits = <>
    <Section title="Limites desta orientação" icon="information-outline" text={report.limitations} />
  </>;
  const mapButton = <>
    <Button title="Buscar atendimento no mapa" icon="map-marker-outline" variant="outline" onPress={() => Linking.openURL("https://www.google.com/maps/search/hospitais+perto+de+mim")} />
  </>;
  const overview = <>
        <View style={[styles.overview, heroShadow]}>
          {urgent ? <GlowBackground from="#963F31" to="#5A2118" glow="#C8644F" /> : <HeroBackground pal={pal} />}
          <View style={styles.overviewTop}><View style={styles.glassIcon}><MaterialCommunityIcons name={urgent ? "alert-circle-outline" : "stethoscope"} size={18} color="white" /></View><Text style={styles.eyebrow}>{urgent ? "Atenção ao próximo passo" : "Leitura do seu relato"}</Text></View>
          <Text style={styles.title}>{analysis.possibleCondition || result.possibleCondition || "Orientação de saúde"}</Text>
          {!isLocal ? <View style={styles.riskPill}><Text style={styles.risk}>{riskText(risk)}</Text></View> : null}
          <Text selectable style={styles.overviewCopy}>{analysis.recommendation || result.recommendation || report.summary}</Text>
          {reminder ? <Text style={[styles.overviewCopy, { fontWeight: "600" }]}>{reminder}</Text> : null}
          <Text style={styles.limit}>Orientação informativa, sem confirmação de diagnóstico.</Text>
          <Text style={styles.limit}>{timelineDate(analysis.createdAt)}{versions.length > 1 ? ` · ${String(versions.at(-1)?._id) === String(analysis._id) ? "Registro mais recente" : "Registro anterior"}` : ""}</Text>
        </View>
  </>;
  return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, desktop && desktopWide]}>
        {desktop ? null : <View style={styles.topbar}><CircleButton icon="arrow-left" label="Voltar" onPress={back} colors={colors} /></View>}
        <PageHeader eyebrow={isLocal ? "Registro anterior · orientação local" : "Entenda o relato e os próximos passos"} title="Sua orientação" colors={colors} desktop={desktop} onBack={back} />
        <View style={styles.body}>
        {isLocal ? <Text style={styles.legacy}>Este registro foi gerado por regras locais ou demonstração, sem análise do Gemini. Faça uma nova análise para obter uma orientação atualizada.</Text> : null}
        {result.emergency ? <EmergencyCard signs={result.emergency.signs} selfHarm={result.emergency.selfHarm} /> : null}
        <Columns ratio={1.6}
          left={wide ? <>{overview}{alerts}{reading}</> : <>{overview}{alerts}{reading}{seek}{talk}{summaryButton}{timeline}{told}{attachment}{limits}{mapButton}</>}
          right={wide ? <>{seek}{talk}{summaryButton}{mapButton}{timeline}{told}{attachment}{limits}</> : null} />
        <MedicalNotice />
        </View>
      </ScrollView>
      <BottomTab navigation={navigation} active="History" />
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  topbar: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  formError: { fontFamily, color: colors.danger, lineHeight: 21, marginVertical: 10 },
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124, gap: 14 },
  body: { gap: 12 },
  empty: { padding: 24, gap: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 18, ...softShadow },
  overview: { borderRadius: 28, padding: 20, gap: 10, overflow: "hidden" },
  overviewTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  glassIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.13)", alignItems: "center", justifyContent: "center" },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontFamily, fontSize: 13, fontWeight: "500", flex: 1 },
  title: { color: "white", fontFamily, fontSize: 24, lineHeight: 30, fontWeight: "600", letterSpacing: -0.5, marginTop: 4 },
  riskPill: { alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.13)" },
  risk: { color: "white", fontFamily, fontSize: 12.5, fontWeight: "600" },
  overviewCopy: { color: "white", fontFamily, fontSize: 15, lineHeight: 23 },
  limit: { color: "rgba(255,255,255,0.66)", fontFamily, fontSize: 12, lineHeight: 17 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  sectionTitle: { color: colors.text, fontWeight: "600", fontFamily, fontSize: 16, letterSpacing: -0.2, flex: 1 },
  answer: { color: colors.text, fontFamily, fontSize: 16.5, lineHeight: 26 },
  lead: { fontWeight: "700" },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#2FA88C", marginTop: 8 },
  inner: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, paddingTop: 16 },
  copy: { color: colors.text, fontFamily, fontSize: 15, lineHeight: 24 },
  listItem: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
  listCopy: { color: colors.text, fontFamily, fontSize: 14.5, lineHeight: 22, flex: 1 },
  alertCard: { backgroundColor: colors.alertSurface, borderWidth: 1, borderColor: colors.alertBorder },
  legacy: { fontFamily, color: colors.alertText, backgroundColor: colors.alertSurface, borderRadius: 18, padding: 16, lineHeight: 21 },
  image: { width: "100%", height: 220, backgroundColor: colors.surface, borderRadius: 22 }
});
