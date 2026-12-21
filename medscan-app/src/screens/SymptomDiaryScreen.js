import { useWide } from "../utils/responsive";
import Columns from "../components/Columns";
import React, { useCallback, useMemo, useState, useEffect } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import LineChart from "../components/LineChart";
import { Card, Chips, Empty, ErrorText, Field, Footnote, Loading, Pill, PrimaryButton, Screen, SectionLabel, Sheet } from "../components/HealthUi";
import { dateTimeLabel, isoDay, parseBrDate, shortDay } from "../utils/healthDates";
import usePersonName from "../utils/usePersonName";

const COMMON = ["Dor de cabeça", "Febre", "Tosse", "Dor de garganta", "Náusea", "Dor abdominal", "Cansaço", "Tontura", "Dor nas costas", "Ansiedade", "Insônia", "Coriza"];
const FEELINGS = [{ id: "better", label: "Melhorou", icon: "arrow-down" }, { id: "same", label: "Igual", icon: "equal" }, { id: "worse", label: "Piorou", icon: "arrow-up" }];
const pad = value => String(value).padStart(2, "0");

export function trendStyle(trend, colors) {
  if (trend === "better") return { label: "Melhorou", icon: "trending-down", color: colors.successText };
  if (trend === "worse") return { label: "Piorou", icon: "trending-up", color: colors.alertText };
  if (trend === "same") return { label: "Igual", icon: "trending-neutral", color: colors.textMuted };
  return null;
}
// Intensity tint from the user's own 0–10 rating, not a clinical scale.
const intensityColor = (value, colors) => value >= 7 ? colors.alertText : value >= 4 ? colors.warning : colors.primaryMedium;

function Bars({ points, colors }) {
  return <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 30 }}>{points.slice(-12).map(point => <View key={String(point._id)} style={{ width: 6, borderRadius: 3, height: Math.max(3, point.intensity * 3), backgroundColor: intensityColor(point.intensity, colors) }} />)}</View>;
}

export default function SymptomDiaryScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const personId = route.params?.personId || "self";
  const selected = route.params?.symptom || null;
  const personName = usePersonName(personId);
  const [data, setData] = useState({ records: [], summary: { trends: [] } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    api.get(`/health/symptoms?personId=${encodeURIComponent(personId)}`)
      .then(response => active && setData(response.data))
      .catch(() => active && setError("Não foi possível carregar o diário. Verifique a conexão e tente de novo."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [personId, revision]));

  const trends = data.summary?.trends || [];
  const trend = selected ? trends.find(item => item.key === selected) : null;
  const names = useMemo(() => [...new Set([...trends.map(item => item.symptom), ...COMMON])].slice(0, 14), [trends]);

  function openNew(symptom = "") { const now = new Date(); setFormError(""); setForm({ symptom, intensity: null, feeling: "", notes: "", date: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`, time: `${pad(now.getHours())}:${pad(now.getMinutes())}` }); }
  // The "+" button in the tab bar opens the form straight away.
  useEffect(() => {
    if (!route.params?.newRecord) return;
    openNew();
    navigation.setParams({ newRecord: undefined });
  }, [route.params?.newRecord]);
  function openEdit(record) { const at = new Date(record.recordedAt); setFormError(""); setForm({ id: record._id, symptom: record.symptom, intensity: record.intensity, feeling: record.feeling || "", notes: record.notes || "", date: `${pad(at.getDate())}/${pad(at.getMonth() + 1)}/${at.getFullYear()}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` }); }
  async function save() {
    if (!form.symptom.trim()) { setFormError("Diga qual sintoma você está registrando."); return; }
    if (form.intensity == null) { setFormError("Escolha a intensidade, de 0 a 10."); return; }
    let recordedAt;
    try {
      const day = parseBrDate(form.date);
      const match = form.time.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
      if (!match) throw new Error("Use o horário no formato 14:30.");
      const [year, month, date] = day.split("-").map(Number);
      recordedAt = new Date(year, month - 1, date, Number(match[1]), Number(match[2]));
      if (recordedAt.getTime() > Date.now() + 60000) throw new Error("O horário não pode estar no futuro.");
    } catch (failure) { setFormError(failure.message); return; }
    setSaving(true); setFormError("");
    try {
      const body = { symptom: form.symptom.trim(), intensity: form.intensity, feeling: form.feeling, notes: form.notes.trim(), recordedAt: recordedAt.toISOString(), monitoredPersonId: personId };
      if (form.id) await api.patch(`/health/symptoms/${form.id}`, body); else await api.post("/health/symptoms", body);
      setForm(null); setRevision(value => value + 1);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível salvar. Tente de novo."); }
    finally { setSaving(false); }
  }
  async function remove() {
    setSaving(true);
    try { await api.delete(`/health/symptoms/${form.id}`); setForm(null); setRevision(value => value + 1); }
    catch (_) { setFormError("Não foi possível apagar. Tente de novo."); }
    finally { setSaving(false); }
  }

  const wide = useWide();
  const sheet = <Sheet visible={Boolean(form)} title={form?.id ? "Editar registro" : "Como está o sintoma?"} onClose={() => setForm(null)} busy={saving} footer={<>
    <ErrorText>{formError}</ErrorText>
    <PrimaryButton title="Salvar no diário" loading={saving} onPress={save} />
    {form?.id ? <PrimaryButton title="Apagar registro" variant="soft" color={colors.danger} disabled={saving} onPress={remove} /> : null}
  </>}>
    {form ? <>
      <Field label="Sintoma" value={form.symptom} onChangeText={symptom => setForm({ ...form, symptom })} placeholder="Ex.: Dor de cabeça" maxLength={80} />
      {!form.id ? <View style={styles.suggestions}>{names.filter(name => name !== form.symptom).slice(0, 8).map(name => <TouchableOpacity key={name} accessibilityRole="button" onPress={() => setForm({ ...form, symptom: name })} style={styles.suggestion}><Text style={styles.suggestionText}>{name}</Text></TouchableOpacity>)}</View> : null}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={styles.fieldLabel}>Intensidade</Text>{form.intensity != null ? <Text style={[styles.fieldLabel, { color: intensityColor(form.intensity, colors) }]}>{form.intensity}/10</Text> : null}</View>
        <View style={styles.scale}>{Array.from({ length: 11 }, (_, value) => <TouchableOpacity key={value} accessibilityRole="radio" accessibilityLabel={`Intensidade ${value}`} accessibilityState={{ selected: form.intensity === value }} onPress={() => setForm({ ...form, intensity: value })} style={[styles.scaleItem, form.intensity === value && { backgroundColor: intensityColor(value, colors), borderColor: intensityColor(value, colors) }]}><Text style={[styles.scaleText, form.intensity === value && { color: "#FFFFFF" }]}>{value}</Text></TouchableOpacity>)}</View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={styles.hint}>Sem incômodo</Text><Text style={styles.hint}>Muito forte</Text></View>
      </View>
      <View style={{ gap: 8 }}><Text style={styles.fieldLabel}>Comparado com a última vez</Text><Chips options={FEELINGS} value={form.feeling} onChange={feeling => setForm({ ...form, feeling })} /></View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field style={{ flex: 1 }} label="Dia" value={form.date} onChangeText={date => setForm({ ...form, date })} keyboardType="numbers-and-punctuation" maxLength={10} />
        <Field style={{ flex: 1 }} label="Horário" value={form.time} onChangeText={time => setForm({ ...form, time })} keyboardType="numbers-and-punctuation" maxLength={5} />
      </View>
      <Field label="O que pode ter influenciado?" value={form.notes} onChangeText={notes => setForm({ ...form, notes })} placeholder="Remédio, alimentação, sono, esforço… (opcional)" multiline maxLength={1000} />
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ligar para o SAMU, 192" onPress={() => Linking.openURL("tel:192")} style={styles.emergency}><MaterialCommunityIcons name="phone-alert" size={20} color={colors.danger} /><Text style={styles.emergencyText}>Sintoma muito forte ou piorando rápido? Ligue 192.</Text></TouchableOpacity>
    </> : null}
  </Sheet>;

  if (selected) {
    const entries = data.records.filter(record => record.key === selected);
    const style = trend ? trendStyle(trend.trend, colors) : null;
    return <Screen navigation={navigation} title={trend?.symptom || "Sintoma"} subtitle={personName} onBack={() => navigation.setParams({ symptom: undefined })} fab={trend ? { label: `Registrar ${trend.symptom}`, onPress: () => openNew(trend.symptom) } : null}>
      {loading && !trend ? <Loading /> : null}
      <ErrorText>{error}</ErrorText>
      {trend ? <Columns left={<>
        <View style={styles.hero}>
          <Text style={[styles.heroValue, { color: intensityColor(trend.latest.intensity, colors) }]}>{trend.latest.intensity}<Text style={styles.heroUnit}>/10</Text></Text>
          <Text style={styles.muted}>Último registro · {dateTimeLabel(trend.latest.recordedAt)}</Text>
          {style ? <View style={{ alignItems: "center" }}><Pill label={trend.previous ? `${style.label}: de ${trend.previous.intensity} para ${trend.latest.intensity}` : `${style.label} (sua avaliação)`} color={style.color} icon={style.icon} /></View> : null}
          {trend.count > 2 ? <Text style={styles.muted}>Começou em {trend.firstIntensity}/10 no dia {shortDay(isoDay(new Date(trend.firstAt)))}.</Text> : null}
        </View>
        {trend.points.length > 1 ? <Card><Text style={styles.panelTitle}>Intensidade ao longo do tempo</Text><LineChart points={trend.points.map(point => ({ x: new Date(point.at).getTime(), y: point.intensity }))} color={colors.primaryMedium} min={0} max={10} accessibilityLabel={`Gráfico de intensidade de ${trend.symptom}`} /></Card> : null}
        </>} right={<>
        <SectionLabel>REGISTROS</SectionLabel>
        <Card padded={false}>{entries.map((entry, index) => <TouchableOpacity key={entry._id} accessibilityRole="button" onPress={() => openEdit(entry)} style={[styles.row, index > 0 && styles.divider]}>
          <View style={[styles.badge, { backgroundColor: `${intensityColor(entry.intensity, colors)}22` }]}><Text style={[styles.badgeText, { color: intensityColor(entry.intensity, colors) }]}>{entry.intensity}</Text></View>
          <View style={{ flex: 1, gap: 2 }}><Text style={styles.rowTitle}>{dateTimeLabel(entry.recordedAt)}</Text>{entry.feeling ? <Text style={styles.muted}>{FEELINGS.find(item => item.id === entry.feeling)?.label}</Text> : null}{entry.notes ? <Text style={styles.muted} numberOfLines={3}>{entry.notes}</Text> : null}</View>
          <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.textMuted} />
        </TouchableOpacity>)}</Card>
      </>} /> : null}
      {sheet}
    </Screen>;
  }

  const quick = <>
    {trends.length ? <Card>
      <Text style={styles.panelTitle}>Registro rápido</Text>
      <Text style={[styles.muted, { marginBottom: 10 }]}>Toque no sintoma para anotar como ele está agora.</Text>
      <View style={styles.suggestions}>{trends.slice(0, 6).map(item => <TouchableOpacity key={item.key} accessibilityRole="button" onPress={() => openNew(item.symptom)} style={styles.quick}><MaterialCommunityIcons name="plus" size={15} color={colors.primary} /><Text style={styles.suggestionText}>{item.symptom}</Text></TouchableOpacity>)}</View>
    </Card> : null}
  </>;
  const following = <>
    {trends.length ? <SectionLabel>ACOMPANHANDO</SectionLabel> : null}
    {trends.length ? <Card padded={false}>{trends.map((item, index) => {
      const style = trendStyle(item.trend, colors);
      return <TouchableOpacity key={item.key} accessibilityRole="button" onPress={() => navigation.setParams({ symptom: item.key })} style={[styles.row, index > 0 && styles.divider]}>
        <View style={[styles.badge, { backgroundColor: `${intensityColor(item.latest.intensity, colors)}22` }]}><Text style={[styles.badgeText, { color: intensityColor(item.latest.intensity, colors) }]}>{item.latest.intensity}</Text></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.rowTitle}>{item.symptom}</Text>
          <Text style={styles.muted}>{dateTimeLabel(item.latest.recordedAt)} · {item.count} {item.count === 1 ? "registro" : "registros"}</Text>
          {style ? <Pill label={item.previous ? `${style.label} · ${item.previous.intensity} → ${item.latest.intensity}` : style.label} color={style.color} icon={style.icon} /> : null}
        </View>
        <Bars points={item.points} colors={colors} />
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
      </TouchableOpacity>;
    })}</Card> : null}
  </>;

  return <Screen navigation={navigation} title="Diário de sintomas" subtitle={personName} fab={{ label: "Registrar sintoma", onPress: () => openNew() }}>
    <ErrorText>{error}</ErrorText>
    {loading && !trends.length ? <Loading /> : null}
    {!loading && !trends.length && !error ? <Card><Empty icon="notebook-heart-outline" title="Anote como você está" text="Registre cada sintoma com uma nota de 0 a 10. O diário mostra se ele melhorou ou piorou e vira um resumo para levar à consulta." action={<PrimaryButton title="Registrar sintoma" icon="plus" onPress={() => openNew()} />} /></Card> : null}
    {trends.length ? <Columns left={wide ? following : quick} right={wide ? quick : following} /> : null}
    {trends.length ? <Footnote>“Melhorou” e “piorou” comparam as suas duas últimas notas. O diário não faz diagnóstico.</Footnote> : null}
    {sheet}
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted },
  hero: { alignItems: "center", gap: 8, paddingVertical: 8 },
  heroValue: { fontFamily, fontSize: 52, fontWeight: "800", letterSpacing: -1 },
  heroUnit: { fontSize: 20, fontWeight: "600", color: colors.textMuted },
  panelTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily, fontSize: 18, fontWeight: "800" },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  scale: { flexDirection: "row", gap: 4 },
  scaleItem: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  scaleText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.text },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  suggestion: { backgroundColor: colors.primaryLight, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  quick: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primaryLight, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 },
  suggestionText: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.primary },
  emergency: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}12` },
  emergencyText: { flex: 1, fontFamily, fontSize: 13, fontWeight: "600", color: colors.danger }
});
