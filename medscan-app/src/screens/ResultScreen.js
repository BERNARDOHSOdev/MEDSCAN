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
import Input from "../components/Input";
import api, { API_ORIGIN } from "../api/client";
import { fontFamily } from "../constants/theme";

import { useAuth } from "../context/AuthContext";
import useAnalysisDraft from "../utils/useAnalysisDraft";

function Section({ title, icon, text, items, alert }) {
  const { colors, styles } = useAppTheme(createStyles);
  if (!text && !items?.length) return null;
  const tone = alert ? colors.alertText : colors.primary;
  return (
    <View style={[styles.card, alert && styles.alertCard]}>
      <View style={styles.sectionHeading}>
        <RoundIcon name={icon} color={tone} size={36} iconSize={18} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {text ? <Text selectable style={styles.copy}>{text}</Text> : null}
      {items?.map((item, index) => (
        <View key={index} style={styles.listItem}>
          <View style={[styles.number, alert && styles.alertNumber]}><Text style={[styles.numberText, alert && { color: colors.alertText }]}>{index + 1}</Text></View>
          <Text selectable style={styles.listCopy}>{typeof item === "string" ? item : [item.label, item.text].filter(Boolean).join(": ")}</Text>
        </View>
      ))}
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
  const owner = user?._id || user?.id;
  const draft = useAnalysisDraft(owner && analysis?._id ? `complement:${owner}:${analysis._id}` : null, { addition: "", status: "editing" });
  const addition = draft.value.addition;
  const setAddition = value => { if (!saving) draft.update({ addition: value, status: "editing" }); };
  const requestRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), [owner]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [versions, setVersions] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");
  const [timelineRevision, setTimelineRevision] = useState(0);
  useEffect(() => {
    setError("");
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
  async function complement() {
    if (saving || !draft.ready || requestRef.current) return;
    if (!addition.trim() || addition.length > 4000) { setError("Escreva a nova informação em até 4.000 caracteres."); return; }
    setSaving(true); setError("");
    const controller = new AbortController(); requestRef.current = controller;
    await draft.update({ status: "submitting" });
    try {
      const form = new FormData();
      form.append("parentAnalysisId", analysis._id);
      form.append("additionalInfo", addition.trim());
      form.append("type", "symptoms");
      const { data } = await api.post("/ai/analyze", form, { timeout: 150000, signal: controller.signal });
      if (!data.analysis?.parentAnalysisId) throw new Error("O serviço precisa ser atualizado para salvar complementos vinculados. Seu texto foi mantido.");
      const updated = getCaseVersions(data.analysis, versions);
      await draft.clear();
      navigation.setParams({ analysis: data.analysis, caseVersions: updated, imageUri: null });

    } catch (failure) { await draft.update({ status: "interrupted" }); if (failure.code === "ERR_CANCELED") return; setError(failure.response?.data?.message || failure.message || "Não foi possível atualizar. Seu texto foi mantido."); }
    finally { requestRef.current = null; setSaving(false); }
  }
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
  const questions = report.questionsForClinician || [];
  // The same blocks in one column on the phone and in two on a computer.
  const alerts = <>
    <Section title="Sinais de alerta: procure atendimento se aparecerem" icon="alert-outline" items={report.redFlags} alert />
  </>;
  const summaryButton = <>
    <Button title="Resumo para levar à consulta" icon="file-document-outline" variant="outline" onPress={() => navigation.navigate("ConsultationSummary", { analysisId: analysis._id, personId: analysis.monitoredPersonId || "self" })} />
  </>;
  const timeline = <>
    <CaseTimeline key={String(analysis._id)} versions={versions} selectedId={analysis._id} loading={timelineLoading} error={timelineError} onRetry={() => setTimelineRevision(value => value + 1)} disabled={saving} onSelect={version => navigation.setParams({ analysis: version, caseVersions: versions, imageUri: null })} />
  </>;
  const told = <>
    {analysis.symptoms ? <Section title="O que você contou" icon="message-text-outline" text={analysis.symptoms} /> : null}
  </>;
  const attachment = <>
    {imageSource ? <Image accessibilityLabel="Imagem enviada para análise" source={imageSource} style={styles.image} resizeMode="contain" onError={() => setAttachmentError("O anexo não está disponível. Isso pode acontecer depois que o serviço é reiniciado; a orientação desta análise continua salva.")} /> : null}
    {attachmentError && !route.params?.imageUri ? <Text accessibilityRole="alert" style={styles.formError}>{attachmentError}</Text> : null}
  </>;
  const reading = <>
    <Section title="Entendendo o seu relato" icon="text-box-outline" text={report.summary} />
    <Section title="O que isso pode significar" icon="lightbulb-outline" text={result.details || analysis.details} />
    <Section title="Pontos relevantes" icon="clipboard-check-outline" items={report.relevantFindings} />
    <Section title="Possíveis explicações" icon="magnify" items={report.possibleExplanations} />
    <Section title="Observações da imagem" icon="image-outline" text={result.visualFindings} />
  </>;
  const nextSteps = <>
    <Section title="O que fazer agora" icon="check-circle-outline" items={report.nextSteps} />
    <Section title="Quando buscar atendimento" icon="hospital-building" text={report.whenToSeekCare} />
  </>;
  const ask = <>
    {questions.length ? <Section title="Para entender melhor" icon="comment-question-outline" items={questions} /> : null}
    <View style={[styles.card, { gap: 14 }]}>
      <View style={[styles.sectionHeading, { marginBottom: 0 }]}><RoundIcon name="message-plus-outline" color={colors.primary} size={36} iconSize={18} /><Text style={styles.sectionTitle}>Adicionar uma informação</Text></View>
      <Text style={styles.hint}>Responda às perguntas ou conte o que mudou. A nova orientação ficará junto desta no prontuário, sem apagar a anterior. Imagens anteriores não são reavaliadas neste complemento de texto.</Text>
      {versions.length > 1 && String(versions.at(-1)?._id) !== String(analysis._id) ? <Text style={styles.hint}>Você está vendo um registro anterior. Este complemento usará o relato daquela versão como base.</Text> : null}
      {questions.length ? <Text style={styles.hint}>Para responder às perguntas acima, use os números: 1 — sua resposta; 2 — sua resposta. Elas serão enviadas junto com o complemento.</Text> : null}
      <Text style={styles.hint} accessibilityLiveRegion="polite">{!draft.ready ? "Recuperando rascunho…" : draft.notice || "O complemento será salvo como rascunho neste dispositivo."}</Text>
      {draft.value.status === "interrupted" ? <Text style={styles.hint}>Tentativa anterior não confirmada. Confira o prontuário antes de enviar novamente. Seu texto foi mantido.</Text> : null}
      <Input editable={!saving && draft.ready} label="O que você quer acrescentar?" value={addition} onChangeText={setAddition} multiline placeholder={questions.length ? "1 — Minha resposta…\n2 — Minha resposta…" : "Ex.: começou ontem à noite e piora quando caminho…"} />
      {!!addition && !saving ? <Button title="Descartar complemento" variant="outline" onPress={() => draft.clear()} /> : null}
      {error ? <Text accessibilityRole="alert" style={styles.formError}>{error}</Text> : null}
      <Button style={desktop ? { alignSelf: "flex-start" } : undefined} title="Atualizar orientação" icon="creation" loading={saving} disabled={!analysis._id || !draft.ready} onPress={complement} />
      {saving ? <Text style={styles.hint}>Estamos analisando o complemento. Em caso de instabilidade, tentaremos novamente automaticamente. Aguarde até dois minutos.</Text> : null}
    </View>
  </>;
  const limits = <>
    <Section title="Limites desta orientação" icon="information-outline" text={report.limitations} />
  </>;
  const mapButton = <>
    <Button title="Buscar atendimento no mapa" icon="map-marker-outline" variant="outline" onPress={() => Linking.openURL("https://www.google.com/maps/search/hospitais+perto+de+mim")} />
  </>;
  const overview = <>
        <View style={[styles.overview, heroShadow]}>
          {urgent ? <GlowBackground from="#963F31" to="#5A2118" glow="#C8644F" /> : <HeroBackground pal={pal} />}
          <View style={styles.overviewTop}><View style={styles.glassIcon}><MaterialCommunityIcons name={urgent ? "alert-circle-outline" : "creation"} size={18} color="white" /></View><Text style={styles.eyebrow}>{urgent ? "Atenção ao próximo passo" : "Leitura do seu relato"}</Text></View>
          <Text style={styles.title}>{analysis.possibleCondition || result.possibleCondition || "Orientação de saúde"}</Text>
          {!isLocal ? <View style={styles.riskPill}><Text style={styles.risk}>Prioridade orientativa: {risk.toLowerCase()}</Text></View> : null}
          <Text selectable style={styles.overviewCopy}>{analysis.recommendation || result.recommendation || report.summary}</Text>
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
        {result.emergency ? <View accessibilityRole="alert" style={styles.emergency}>
          <View style={styles.overviewTop}><MaterialCommunityIcons name="phone-alert" size={24} color="white" /><Text style={styles.eyebrow}>POSSÍVEL EMERGÊNCIA</Text></View>
          <Text style={styles.emergencyTitle}>Ligue 192 agora</Text>
          <Text style={styles.emergencyCopy}>Seu relato menciona: {(result.emergency.signs || []).join(", ").toLowerCase()}. Não espere pelo aplicativo.</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ligar para o SAMU, 192" onPress={() => Linking.openURL("tel:192")} style={styles.callButton}><MaterialCommunityIcons name="phone" size={22} color="#B42318" /><Text style={styles.callText}>Ligar para o SAMU · 192</Text></TouchableOpacity>
          {result.emergency.selfHarm ? <TouchableOpacity accessibilityRole="button" onPress={() => Linking.openURL("tel:188")} style={[styles.callButton, { backgroundColor: "#FFFFFF22" }]}><MaterialCommunityIcons name="hand-heart-outline" size={22} color="white" /><Text style={[styles.callText, { color: "white" }]}>Conversar com o CVV · 188</Text></TouchableOpacity> : null}
        </View> : null}
        <Columns ratio={1.6}
          left={wide ? <>{overview}{alerts}{reading}{ask}</> : <>{overview}{alerts}{summaryButton}{timeline}{told}{attachment}{reading}{nextSteps}{ask}{limits}{mapButton}</>}
          right={wide ? <>{nextSteps}{summaryButton}{mapButton}{timeline}{told}{attachment}{limits}</> : null} />
        <MedicalNotice />
        </View>
      </ScrollView>
      <BottomTab navigation={navigation} active="History" />
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  emergency: { backgroundColor: "#B42318", borderRadius: 26, padding: 20, gap: 10 },
  emergencyTitle: { fontFamily, fontSize: 28, fontWeight: "700", color: "white", letterSpacing: -0.5 },
  emergencyCopy: { fontFamily, fontSize: 15, lineHeight: 22, color: "white" },
  callButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "white", borderRadius: 999, paddingVertical: 15, marginTop: 4 },
  callText: { fontFamily, fontSize: 16, fontWeight: "700", color: "#B42318" },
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
  copy: { color: colors.text, fontFamily, fontSize: 15, lineHeight: 24 },
  listItem: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
  listCopy: { color: colors.text, fontFamily, fontSize: 14.5, lineHeight: 22, flex: 1 },
  number: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center", marginTop: -1 },
  numberText: { color: colors.primary, fontFamily, fontSize: 11.5, fontWeight: "700" },
  alertCard: { backgroundColor: colors.alertSurface, borderWidth: 1, borderColor: colors.alertBorder },
  alertNumber: { backgroundColor: colors.alertNumber },
  hint: { fontFamily, fontSize: 12.5, lineHeight: 19, color: colors.textMuted },
  legacy: { fontFamily, color: colors.alertText, backgroundColor: colors.alertSurface, borderRadius: 18, padding: 16, lineHeight: 21 },
  image: { width: "100%", height: 220, backgroundColor: colors.surface, borderRadius: 22 }
});
