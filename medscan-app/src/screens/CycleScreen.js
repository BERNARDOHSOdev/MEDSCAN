import { useDesktop, useWide } from "../utils/responsive";
import { HeaderAction } from "../components/Header";
import Columns from "../components/Columns";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { Card, Chips, Empty, ErrorText, Field, Footnote, Loading, PrimaryButton, Screen, SectionLabel, Sheet } from "../components/HealthUi";
import { CYCLE_SYMPTOMS, FLOWS, dayMarks } from "../utils/cycleCalendar";
import { brDate, daysBetween, isoDay, longDay, parseBrDate, shortDay } from "../utils/healthDates";
import { CalendarHero, MonthCalendar } from "../components/MonthCalendar";
import usePersonName from "../utils/usePersonName";

const PINK = "#C0607A", PINK_DARK = "#EBA0B8";

export default function CycleScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const personId = route.params?.personId || "self";
  const personName = usePersonName(personId);
  const pink = isDark ? PINK_DARK : PINK;
  const today = isoDay();
  const [data, setData] = useState({ records: [], summary: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [month, setMonth] = useState(() => { const now = new Date(); return { year: now.getFullYear(), month: now.getMonth() }; });
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    api.get(`/health/cycle?personId=${encodeURIComponent(personId)}&today=${today}`)
      .then(response => active && setData(response.data))
      .catch(() => active && setError("Não foi possível carregar o ciclo. Verifique a conexão e tente de novo."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [personId, revision]));

  const summary = data.summary;
  const marks = useMemo(() => dayMarks(data.records, summary, today), [data, today]);

  function open(record, startDay) {
    setFormError("");
    setForm(record
      ? { id: record._id, start: brDate(record.startDate), end: record.endDate ? brDate(record.endDate) : "", flow: record.flow || "", symptoms: record.symptoms || [], notes: record.notes || "" }
      : { start: brDate(startDay || today), end: "", flow: "", symptoms: [], notes: "" });
  }
  async function save() {
    let startDate, endDate = "";
    try { startDate = parseBrDate(form.start); if (form.end.trim()) endDate = parseBrDate(form.end); } catch (failure) { setFormError(failure.message); return; }
    setSaving(true); setFormError("");
    try {
      const body = { startDate, endDate, flow: form.flow, symptoms: form.symptoms, notes: form.notes, today, monitoredPersonId: personId };
      if (form.id) await api.patch(`/health/cycle/${form.id}`, body); else await api.post("/health/cycle", body);
      setForm(null); setRevision(value => value + 1);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível salvar. Tente de novo."); }
    finally { setSaving(false); }
  }
  async function remove() {
    setSaving(true); setFormError("");
    try { await api.delete(`/health/cycle/${form.id}`); setForm(null); setRevision(value => value + 1); }
    catch (_) { setFormError("Não foi possível apagar. Tente de novo."); }
    finally { setSaving(false); }
  }
  // The "+" button in the tab bar opens the form straight away.
  useEffect(() => {
    if (!route.params?.newRecord) return;
    open(null);
    navigation.setParams({ newRecord: undefined });
  }, [route.params?.newRecord]);
  function shift(amount) { setMonth(current => { const date = new Date(current.year, current.month + amount, 1); return { year: date.getFullYear(), month: date.getMonth() }; }); }

  const desktop = useDesktop(), wide = useWide();
  const late = summary?.daysUntilNext != null && summary.daysUntilNext < 0;
  const stat = (value, unit, labelText) => <View style={styles.stat}><Text style={styles.statValue}>{value ?? "–"}<Text style={styles.statUnit}>{value != null ? ` ${value === 1 ? unit.replace(/s$/, "") : unit}` : ""}</Text></Text><Text style={styles.statLabel}>{labelText}</Text></View>;

  const statsCard = summary?.lastStart ? <Card style={styles.stats} padded={false}>
      {stat(summary.averageCycle, "dias", "Ciclo médio")}
      <View style={styles.statDivider} />
      {stat(summary.averagePeriod, "dias", "Menstruação")}
      <View style={styles.statDivider} />
      {stat(summary.variation, "dias", "Variação")}
    </Card> : null;

  return <Screen navigation={navigation} title="Ciclo menstrual" subtitle={personName} right={desktop && data.records.length ? <HeaderAction text="Registrar menstruação" onPress={() => open(null)} /> : null}>
    {loading && !data.records.length ? <Loading /> : null}
    <ErrorText>{error}</ErrorText>
    {!loading && !data.records.length && !error ? <Card><Empty icon="water-outline" title="Acompanhe seu ciclo" text="Registre o primeiro dia de cada menstruação. Com dois registros, o MEDSCAN estima o próximo ciclo e mostra como ele varia." action={<PrimaryButton title="Registrar menstruação" icon="plus" onPress={() => open(null)} color={pink} />} /></Card> : null}

    <Columns ratio={1.25} left={<>
    {summary?.lastStart ? <CalendarHero color={pink} ringTop="DIA" ringValue={summary.cycleDay} ringCaption="do ciclo"
      label={summary.nextStart ? (late ? "Menstruação prevista para" : "Próxima menstruação") : "Última menstruação"}
      title={summary.nextStart ? (late ? longDay(summary.nextStart) : summary.daysUntilNext === 0 ? "Hoje" : summary.daysUntilNext === 1 ? "Amanhã" : `Em ${summary.daysUntilNext} dias`) : longDay(summary.lastStart)}
      text={summary.nextStart ? (late ? `Atraso de ${-summary.daysUntilNext} ${summary.daysUntilNext === -1 ? "dia" : "dias"} em relação à média.` : `Por volta de ${longDay(summary.nextStart)}`) : "Registre mais um ciclo para ver a previsão."} /> : null}

    {data.records.length && !desktop ? <PrimaryButton title="Registrar menstruação" icon="plus" onPress={() => open(null)} color={pink} /> : null}

    {wide ? null : statsCard}

    {data.records.length ? <MonthCalendar color={pink} overline="SEU CICLO" month={month} onShift={shift} onToday={() => { const now = new Date(); setMonth({ year: now.getFullYear(), month: now.getMonth() }); }}
      onSelect={day => day <= today ? open(data.records.find(record => record.startDate <= day && (record.endDate || record.startDate) >= day), day) : null}
      marks={day => ({ period: { fill: true, label: "menstruação" }, predicted: { dashed: true, label: "previsão de menstruação" }, fertile: { tint: colors.purple, label: "janela fértil estimada" } })[marks[day]] || null}
      legend={[{ kind: "fill", label: "Menstruação" }, { kind: "dashed", label: "Previsão" }, { kind: "tint", color: colors.purple, label: "Janela fértil estimada" }]} /> : null}

    </>} right={<>
    {wide ? statsCard : null}
    {data.records.length ? <SectionLabel>HISTÓRICO</SectionLabel> : null}
    {data.records.length ? <Card padded={false}>{data.records.map((record, index) => {
      const days = record.endDate ? daysBetween(record.startDate, record.endDate) + 1 : null;
      const flow = FLOWS.find(item => item.id === record.flow);
      const next = data.records[index - 1];
      return <TouchableOpacity key={record._id} accessibilityRole="button" onPress={() => open(record)} style={[styles.historyRow, index > 0 && styles.divider]}>
        <View style={[styles.historyIcon, { backgroundColor: `${pink}1F` }]}><MaterialCommunityIcons name="water" size={20} color={pink} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>{shortDay(record.startDate)}{record.endDate ? ` – ${shortDay(record.endDate)}` : ""} <Text style={styles.muted}>{record.startDate.slice(0, 4)}</Text></Text>
          <Text style={styles.muted}>{[days ? `${days} ${days === 1 ? "dia" : "dias"}` : "Término não registrado", flow ? `fluxo ${flow.label.toLowerCase()}` : null, next ? `ciclo de ${daysBetween(record.startDate, next.startDate)} dias` : null].filter(Boolean).join(" · ")}</Text>
          {record.symptoms?.length ? <Text style={styles.muted} numberOfLines={1}>{record.symptoms.map(id => CYCLE_SYMPTOMS.find(item => item.id === id)?.label).filter(Boolean).join(", ")}</Text> : null}
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
      </TouchableOpacity>;
    })}</Card> : null}
    {data.records.length ? <Footnote>Previsões são estimativas pelo calendário, a partir dos seus registros. Não servem como método para evitar ou planejar gravidez.</Footnote> : null}
    </>} />

    <Sheet visible={Boolean(form)} title={form?.id ? "Editar menstruação" : "Registrar menstruação"} onClose={() => setForm(null)} busy={saving} footer={<>
      <ErrorText>{formError}</ErrorText>
      <PrimaryButton title="Salvar" loading={saving} onPress={save} color={pink} />
      {form?.id ? <PrimaryButton title="Apagar registro" variant="soft" color={colors.danger} disabled={saving} onPress={remove} /> : null}
    </>}>
      {form ? <>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Field style={{ flex: 1 }} label="Primeiro dia" value={form.start} onChangeText={start => setForm({ ...form, start })} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
          <Field style={{ flex: 1 }} label="Último dia" value={form.end} onChangeText={end => setForm({ ...form, end })} placeholder="Ainda não" keyboardType="numbers-and-punctuation" maxLength={10} />
        </View>
        <View style={{ gap: 8 }}><Text style={styles.fieldLabel}>Fluxo</Text><Chips options={FLOWS} value={form.flow} onChange={flow => setForm({ ...form, flow })} color={pink} /></View>
        <View style={{ gap: 8 }}><Text style={styles.fieldLabel}>Sintomas</Text><Chips multiple options={CYCLE_SYMPTOMS} value={form.symptoms} onChange={symptoms => setForm({ ...form, symptoms })} color={pink} /></View>
        <Field label="Observações" value={form.notes} onChangeText={notes => setForm({ ...form, notes })} placeholder="Opcional" multiline maxLength={1000} />
      </> : null}
    </Sheet>
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19, fontWeight: "400" },
  stats: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
  stat: { flex: 1, alignItems: "center", gap: 3 },
  statValue: { fontFamily, fontSize: 22, fontWeight: "800", color: colors.text },
  statUnit: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  statLabel: { fontFamily, fontSize: 12, color: colors.textMuted },
  statDivider: { width: 1, alignSelf: "stretch", backgroundColor: colors.border },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  historyIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text }
});
