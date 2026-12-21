import Columns from "../components/Columns";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { Card, Chips, ErrorText, Footnote, IconBubble, Loading, Pill, PrimaryButton, Screen, SectionLabel } from "../components/HealthUi";
import { addDays, dateTimeLabel, isoDay, longDay } from "../utils/healthDates";
import { formatNumber } from "../utils/labCatalog";
import usePersonName from "../utils/usePersonName";
import { printSummary } from "../utils/printSummary";
import { consultationChangesHtml } from "../utils/consultationChangesHtml";
import { trendStyle } from "./SymptomDiaryScreen";

const PERIODS = [{ id: "auto", label: "Última consulta" }, { id: "30", label: "30 dias" }, { id: "90", label: "90 dias" }, { id: "180", label: "6 meses" }];
const signed = value => `${value > 0 ? "+" : "−"}${formatNumber(Math.abs(value))}`;

export default function ConsultationModeScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const personId = route.params?.personId || "self";
  const personName = usePersonName(personId);
  const [period, setPeriod] = useState("auto");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    const today = isoDay();
    const since = period === "auto" ? "" : addDays(today, -Number(period));
    setLoading(true); setError("");
    api.get(`/consultation/changes?personId=${encodeURIComponent(personId)}&today=${today}${since ? `&since=${since}` : ""}`)
      .then(response => active && setData(response.data))
      .catch(() => active && setError("Não foi possível montar o resumo. Verifique a conexão e tente de novo."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [personId, period]));

  const empty = [];
  if (data && !data.vitals.length) empty.push("sinais vitais");
  if (data && !data.labs.length) empty.push("exames");
  if (data && !data.symptoms.length) empty.push("sintomas");
  if (data && !data.medications.started.length && !data.medications.ended.length) empty.push("medicamentos");

  return <Screen navigation={navigation} title="Modo consulta" subtitle={personName || "O que mudou desde a última vez"}>
    <Chips scroll options={PERIODS} value={period} onChange={value => setPeriod(value || "auto")} />
    <ErrorText>{error}</ErrorText>
    {loading && !data ? <Loading /> : null}
    {data ? <><Columns ratio={1.2} left={<>
      <View style={styles.banner}>
        <IconBubble icon="calendar-arrow-right" color={colors.primary} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.bannerLabel}>MUDANÇAS DESDE</Text>
          <Text style={styles.bannerTitle}>{longDay(data.since)}</Text>
          <Text style={styles.muted}>{data.sinceSource === "appointment" ? `Sua última consulta${data.lastAppointment?.name ? `: ${data.lastAppointment.name}` : ""}${data.lastAppointment?.professional ? ` com ${data.lastAppointment.professional}` : ""}` : data.sinceSource === "default" ? "Nenhuma consulta anterior registrada. Mostrando os últimos 90 dias." : "Período escolhido por você."}</Text>
        </View>
      </View>

      {data.nextAppointment ? <Card style={{ gap: 8 }}>
        <View style={styles.inline}><MaterialCommunityIcons name="calendar-clock" size={20} color={colors.primary} /><Text style={styles.cardTitle}>Próxima consulta</Text></View>
        <Text style={styles.big}>{longDay(data.nextAppointment.date)} às {data.nextAppointment.time}</Text>
        <Text style={styles.muted}>{[data.nextAppointment.name, data.nextAppointment.professional, data.nextAppointment.location].filter(Boolean).join(" · ")}</Text>
        {data.nextAppointment.questions ? <View style={styles.questions}><Text style={styles.label}>Suas perguntas</Text><Text style={styles.body}>{data.nextAppointment.questions}</Text></View> : null}
      </Card> : null}

      {data.vitals.length ? <><SectionLabel>SINAIS VITAIS</SectionLabel><Card padded={false}>{data.vitals.map((vital, index) => <View key={vital.key} style={[styles.row, index > 0 && styles.divider]}>
        <View style={{ flex: 1, gap: 2 }}><Text style={styles.rowTitle}>{vital.label}</Text><Text style={styles.muted}>{vital.count} {vital.count === 1 ? "medição" : "medições"} no período · última {dateTimeLabel(vital.now.at)}</Text></View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <Text style={styles.value}>{vital.before ? <Text style={styles.before}>{typeof vital.before.value === "number" ? formatNumber(vital.before.value) : vital.before.value} → </Text> : null}{typeof vital.now.value === "number" ? formatNumber(vital.now.value) : vital.now.value} <Text style={styles.unit}>{vital.unit}</Text></Text>
          {vital.change ? <Text style={styles.delta}>{signed(vital.change)} {vital.unit}</Text> : !vital.before ? <Text style={styles.muted}>Primeira medição</Text> : null}
        </View>
      </View>)}</Card></> : null}

      {data.labs.length ? <><SectionLabel>EXAMES NOVOS</SectionLabel><Card padded={false}>{data.labs.map((lab, index) => <View key={lab.key} style={[styles.row, index > 0 && styles.divider]}>
        <View style={{ flex: 1, gap: 3 }}><Text style={styles.rowTitle}>{lab.name}</Text><Text style={styles.muted}>{longDay(lab.latest.date)}{lab.previous ? ` · antes: ${formatNumber(lab.previous.value)} (${longDay(lab.previous.date)})` : " · primeiro registro"}</Text>{lab.outside ? <Pill label={lab.outside === "above" ? "Acima da referência do laudo" : "Abaixo da referência do laudo"} color={colors.alertText} icon="information-outline" /> : null}</View>
        <View style={{ alignItems: "flex-end", gap: 2 }}><Text style={styles.value}>{formatNumber(lab.latest.value)} <Text style={styles.unit}>{lab.unit}</Text></Text>{lab.change ? <Text style={styles.delta}>{signed(lab.change)}{lab.changePercent != null ? ` (${signed(lab.changePercent)}%)` : ""}</Text> : null}</View>
      </View>)}</Card></> : null}

      </>} right={<>
      {data.symptoms.length ? <><SectionLabel>SINTOMAS</SectionLabel><Card padded={false}>{data.symptoms.map((item, index) => { const style = trendStyle(item.trend, colors); return <View key={item.key} style={[styles.row, index > 0 && styles.divider]}>
        <View style={{ flex: 1, gap: 3 }}><Text style={styles.rowTitle}>{item.symptom}</Text><Text style={styles.muted}>{item.count} {item.count === 1 ? "registro" : "registros"} · desde {longDay(isoDay(new Date(item.firstAt)))}</Text>{style ? <Pill label={item.previous ? `${style.label} · ${item.previous.intensity} → ${item.latest.intensity}` : style.label} color={style.color} icon={style.icon} /> : null}</View>
        <Text style={styles.value}>{item.latest.intensity}<Text style={styles.unit}>/10</Text></Text>
      </View>; })}</Card></> : null}

      {data.medications.started.length || data.medications.ended.length ? <><SectionLabel>MEDICAMENTOS</SectionLabel><Card style={{ gap: 10 }}>
        {data.medications.started.map(item => <View key={`s${item.name}`} style={styles.inline}><MaterialCommunityIcons name="plus-circle-outline" size={20} color={colors.primary} /><Text style={[styles.body, { flex: 1 }]}>Começou <Text style={styles.rowTitle}>{item.name}</Text> {item.dose} em {longDay(item.startDate)}</Text></View>)}
        {data.medications.ended.map(item => <View key={`e${item.name}`} style={styles.inline}><MaterialCommunityIcons name="minus-circle-outline" size={20} color={colors.textMuted} /><Text style={[styles.body, { flex: 1 }]}>{item.status === "paused" ? "Pausou" : "Terminou"} <Text style={styles.rowTitle}>{item.name}</Text> em {longDay(item.endDate)}</Text></View>)}
      </Card></> : null}

      {data.allergies.length ? <><SectionLabel>ALERGIAS NOVAS</SectionLabel><Card style={{ gap: 8 }}>{data.allergies.map(item => <View key={item.name} style={styles.inline}><MaterialCommunityIcons name="shield-alert-outline" size={20} color={colors.danger} /><Text style={[styles.body, { flex: 1 }]}><Text style={styles.rowTitle}>{item.name}</Text>{item.reaction ? ` · ${item.reaction}` : ""}</Text></View>)}</Card></> : null}

      {data.cycle?.lastStart ? <><SectionLabel>CICLO MENSTRUAL</SectionLabel><Card style={{ gap: 4 }}><Text style={styles.body}>Última menstruação em <Text style={styles.rowTitle}>{longDay(data.cycle.lastStart)}</Text>{data.cycle.averageCycle ? `, ciclo médio de ${data.cycle.averageCycle} dias` : ""}{data.cycle.variation != null ? ` (variação de ${data.cycle.variation} dias)` : ""}.</Text></Card></> : null}

      {data.analyses.length ? <><SectionLabel>CONVERSAS COM A IA</SectionLabel><Card style={{ gap: 6 }}><Text style={styles.body}>{data.analyses.length} {data.analyses.length === 1 ? "relato registrado" : "relatos registrados"} no período. Abra o prontuário para ver as orientações.</Text></Card></> : null}

      {empty.length ? <Text style={styles.empty}>Sem registros no período: {empty.join(", ")}.</Text> : null}

      <View style={{ gap: 10, marginTop: 6 }}>
        <PrimaryButton title="Compartilhar com o médico" icon="link-variant" onPress={() => navigation.navigate("DoctorShare", { personId })} />
        <PrimaryButton title="Imprimir ou salvar em PDF" icon="file-pdf-box" variant="soft" loading={printing} onPress={async () => { setPrinting(true); try { await printSummary(consultationChangesHtml(data)); } catch (failure) { setError(failure.message || "Não foi possível abrir a impressão."); } finally { setPrinting(false); } }} />
      </View>
      </>} />
      <Footnote>Comparações entre os seus registros. Não indicam se algo está bom ou ruim: isso é com o profissional de saúde.</Footnote>
    </> : null}
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  banner: { flexDirection: "row", gap: 14, alignItems: "center", padding: 16, borderRadius: 20, backgroundColor: colors.primaryLight },
  bannerLabel: { fontFamily, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, color: colors.primary },
  bannerTitle: { fontFamily, fontSize: 22, fontWeight: "800", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  big: { fontFamily, fontSize: 20, fontWeight: "800", color: colors.text },
  questions: { backgroundColor: colors.background, borderRadius: 14, padding: 12, gap: 4 },
  label: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted },
  body: { fontFamily, fontSize: 14, color: colors.text, lineHeight: 21 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  value: { fontFamily, fontSize: 18, fontWeight: "800", color: colors.text },
  before: { fontSize: 14, fontWeight: "600", color: colors.textMuted },
  unit: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  delta: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted },
  empty: { fontFamily, fontSize: 13, color: colors.textMuted, textAlign: "center" }
});
