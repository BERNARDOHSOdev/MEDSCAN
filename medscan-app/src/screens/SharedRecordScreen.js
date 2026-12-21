import Columns from "../components/Columns";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import MedscanWordmark from "../components/MedscanWordmark";
import { Card, Empty, ErrorText, Field, Footnote, IconBubble, Loading, Pill, PrimaryButton, Screen, SectionLabel } from "../components/HealthUi";
import ExamGrid from "../components/ExamGrid";
import ExamViewer from "../components/ExamViewer";
import { forgetExamImages, sharedSource } from "../components/ExamImage";
import { SHARE_SECTIONS } from "../utils/shareSections";
import { dateTimeLabel, longDay } from "../utils/healthDates";
import { formatNumber, referenceLabel } from "../utils/labCatalog";
import { trendStyle } from "./SymptomDiaryScreen";

// Public page opened by a health professional from a link or QR code. Works
// without login; the professional's name is logged for the patient first.
export default function SharedRecordScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const token = route.params?.token || "";
  const [preview, setPreview] = useState(null);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [registry, setRegistry] = useState("");
  const [opening, setOpening] = useState(false);
  const [exam, setExam] = useState(null);
  const source = useMemo(() => sharedSource(token, record?.viewKey || ""), [token, record?.viewKey]);
  useEffect(() => forgetExamImages, []);

  useEffect(() => {
    let active = true;
    api.get(`/public/share/${encodeURIComponent(token)}`).then(response => active && setPreview(response.data)).catch(failure => active && setError(failure.response?.data?.message || "Não foi possível abrir este link.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  async function open() {
    if (name.trim().length < 3) { setError("Informe seu nome completo."); return; }
    setOpening(true); setError("");
    try { const response = await api.post(`/public/share/${encodeURIComponent(token)}/open`, { viewerName: name.trim(), viewerRegistry: registry.trim() }); setRecord(response.data); }
    catch (failure) { setError(failure.response?.data?.message || "Não foi possível abrir. Tente de novo."); }
    finally { setOpening(false); }
  }

  const brand = <View style={styles.brand}><MaterialCommunityIcons name="pulse" size={20} color={colors.primary} /><MedscanWordmark size={16} dark={colors.primary} light={colors.primaryMedium} /></View>;

  if (!record) return <Screen narrow navigation={navigation} title="Prontuário compartilhado" bottomTab={false} onBack={() => navigation.navigate("Welcome")}>
    {brand}
    {loading ? <Loading /> : null}
    {!loading && !preview ? <Card><Empty icon="link-variant-off" title="Link indisponível" text={error || "Este link não existe, expirou ou foi encerrado."} /></Card> : null}
    {preview ? <>
      <Card style={{ gap: 14 }}>
        <IconBubble icon="account-heart-outline" color={colors.primary} size={52} />
        <Text style={styles.title}>{preview.firstName} compartilhou o prontuário com você</Text>
        <Text style={styles.muted}>Acesso somente leitura, válido até {dateTimeLabel(preview.expiresAt)}.</Text>
        <Text style={styles.muted}>Inclui: {preview.sections.map(id => SHARE_SECTIONS.find(item => item.id === id)?.label).filter(Boolean).join(", ")}.</Text>
      </Card>
      <Card style={{ gap: 14 }}>
        <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Nome completo" maxLength={120} />
        <Field label="Registro profissional (opcional)" value={registry} onChangeText={setRegistry} placeholder="Ex.: CRM-MG 12345" maxLength={40} />
        <View style={styles.notice}><MaterialCommunityIcons name="eye-outline" size={18} color={colors.primary} /><Text style={[styles.muted, { flex: 1 }]}>{preview.firstName} verá seu nome, o horário e o tipo de aparelho usado neste acesso.</Text></View>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton title="Abrir prontuário" icon="lock-open-outline" loading={opening} onPress={open} />
      </Card>
    </> : null}
  </Screen>;

  const has = section => record.sections.includes(section);
  const listOrEmpty = (items, render, empty) => items?.length ? items.map(render) : <Text style={styles.muted}>{empty}</Text>;
  return <Screen navigation={navigation} title="Prontuário compartilhado" subtitle={`Válido até ${dateTimeLabel(record.expiresAt)}`} bottomTab={false} onBack={() => navigation.navigate("Welcome")}>
    {brand}
    <View style={styles.person}><Text style={styles.personName}>{record.person.name}</Text>{record.person.age != null ? <Text style={styles.muted}>{record.person.age} anos</Text> : null}<Text style={styles.muted}>Gerado em {dateTimeLabel(record.generatedAt)}</Text></View>

    <Columns ratio={1} left={<>
    {has("allergies") ? <><SectionLabel>ALERGIAS</SectionLabel><Card style={styles.gap}>{listOrEmpty(record.allergies, item => <View key={item.name} style={styles.item}><MaterialCommunityIcons name="shield-alert-outline" size={18} color={colors.danger} /><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text>{item.reaction || item.severity ? <Text style={styles.muted}>{[item.reaction, item.severity].filter(Boolean).join(" · ")}</Text> : null}</View></View>, "Nenhuma alergia registrada.")}</Card></> : null}

    {has("medications") ? <><SectionLabel>MEDICAMENTOS EM USO</SectionLabel><Card style={styles.gap}>{listOrEmpty(record.medications, item => <View key={item.name + item.dose} style={styles.item}><MaterialCommunityIcons name="pill" size={18} color={colors.primary} /><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name} <Text style={styles.muted}>{item.dose}</Text></Text>{item.times?.length ? <Text style={styles.muted}>Horários: {item.times.join(", ")}</Text> : null}</View></View>, "Nenhum medicamento ativo registrado.")}</Card></> : null}

    {has("vitals") ? <><SectionLabel>SINAIS VITAIS (ÚLTIMA MEDIÇÃO)</SectionLabel><Card padded={false}>{record.vitals?.length ? record.vitals.map((vital, index) => <View key={vital.key} style={[styles.row, index > 0 && styles.divider]}><Text style={[styles.itemTitle, { flex: 1 }]}>{vital.label}</Text><View style={{ alignItems: "flex-end" }}><Text style={styles.value}>{typeof vital.value === "number" ? formatNumber(vital.value) : vital.value} <Text style={styles.muted}>{vital.unit}</Text></Text><Text style={styles.muted}>{dateTimeLabel(vital.at)}</Text></View></View>) : <Text style={[styles.muted, { padding: 16 }]}>Nenhuma medição registrada.</Text>}</Card></> : null}

    </>} right={<>
    {has("labs") ? <><SectionLabel>EXAMES</SectionLabel><Card padded={false}>{record.labs?.length ? record.labs.map((lab, index) => <View key={lab.key} style={[styles.row, index > 0 && styles.divider]}>
      <View style={{ flex: 1, gap: 2 }}><Text style={styles.itemTitle}>{lab.name}</Text><Text style={styles.muted}>{longDay(lab.latest.date)}{lab.previous ? ` · anterior ${formatNumber(lab.previous.value)} em ${longDay(lab.previous.date)}` : ""}</Text>{lab.latest.referenceMin != null || lab.latest.referenceMax != null ? <Text style={styles.muted}>Ref. do laudo: {referenceLabel(lab.latest.referenceMin, lab.latest.referenceMax)}</Text> : null}</View>
      <Text style={styles.value}>{formatNumber(lab.latest.value)} <Text style={styles.muted}>{lab.latest.unit}</Text></Text>
    </View>) : <Text style={[styles.muted, { padding: 16 }]}>Nenhum exame registrado.</Text>}</Card></> : null}

    {has("symptoms") ? <><SectionLabel>SINTOMAS (ÚLTIMOS 90 DIAS)</SectionLabel><Card padded={false}>{record.symptoms?.length ? record.symptoms.map((item, index) => { const style = trendStyle(item.trend, colors); return <View key={item.key} style={[styles.row, index > 0 && styles.divider]}>
      <View style={{ flex: 1, gap: 3 }}><Text style={styles.itemTitle}>{item.symptom}</Text><Text style={styles.muted}>{item.count} {item.count === 1 ? "registro" : "registros"} · último {dateTimeLabel(item.latest.at)}</Text>{style ? <Pill label={item.previous ? `${style.label} · ${item.previous.intensity} → ${item.latest.intensity}` : style.label} color={style.color} icon={style.icon} /> : null}</View>
      <Text style={styles.value}>{item.latest.intensity}<Text style={styles.muted}>/10</Text></Text>
    </View>; }) : <Text style={[styles.muted, { padding: 16 }]}>Nenhum sintoma registrado nos últimos 90 dias.</Text>}</Card></> : null}

    {has("vaccines") ? <><SectionLabel>VACINAS</SectionLabel><Card style={styles.gap}>{listOrEmpty(record.vaccines, item => <View key={item.name + item.date} style={styles.item}><MaterialCommunityIcons name="needle" size={18} color={colors.primary} /><Text style={[styles.itemTitle, { flex: 1 }]}>{item.name}</Text><Text style={styles.muted}>{item.date ? longDay(item.date) : ""}</Text></View>, "Nenhuma vacina registrada.")}</Card></> : null}

    {has("cycle") && record.cycle?.lastStart ? <><SectionLabel>CICLO MENSTRUAL</SectionLabel><Card style={styles.gap}>
      <Text style={styles.itemTitle}>Última menstruação: {longDay(record.cycle.lastStart)}</Text>
      {record.cycle.averageCycle ? <Text style={styles.muted}>Ciclo médio de {record.cycle.averageCycle} dias{record.cycle.variation != null ? `, variação de ${record.cycle.variation} dias` : ""}{record.cycle.averagePeriod ? ` · menstruação de ${record.cycle.averagePeriod} dias` : ""}.</Text> : null}
    </Card></> : null}

    </>} />

    {has("files") ? <><SectionLabel>ARQUIVOS DE EXAMES</SectionLabel>{record.files?.length ? <ExamGrid files={record.files} source={source} fullDate onOpen={setExam} /> : <Card><Text style={styles.muted}>Nenhum arquivo de exame guardado.</Text></Card>}
      <ExamViewer file={exam} source={source} personName={record.person.name} onClose={() => setExam(null)} /></> : null}

    <Footnote>Informações registradas pelo próprio paciente no MEDSCAN, sem verificação. Não substituem o prontuário clínico nem exames originais.</Footnote>
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center" },
  title: { fontFamily, fontSize: 21, fontWeight: "800", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19, fontWeight: "400" },
  notice: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.primaryLight },
  person: { alignItems: "center", gap: 2, paddingVertical: 6 },
  personName: { fontFamily, fontSize: 24, fontWeight: "800", color: colors.text, textAlign: "center" },
  gap: { gap: 12 },
  item: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  value: { fontFamily, fontSize: 17, fontWeight: "800", color: colors.text }
});
