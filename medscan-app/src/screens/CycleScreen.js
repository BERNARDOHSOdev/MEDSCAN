import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { Card, Chips, Empty, ErrorText, Field, Footnote, Loading, PrimaryButton, Screen, SectionLabel, Sheet } from "../components/HealthUi";
import { CYCLE_SYMPTOMS, FLOWS, dayMarks } from "../utils/cycleCalendar";
import { MONTH_NAMES, brDate, daysBetween, isoDay, longDay, monthGrid, parseBrDate, shortDay } from "../utils/healthDates";
import usePersonName from "../utils/usePersonName";

const PINK = "#D9577E", PINK_DARK = "#F497B5";
const WEEK = ["D", "S", "T", "Q", "Q", "S", "S"];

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
  const grid = useMemo(() => monthGrid(month.year, month.month), [month]);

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
  function shift(amount) { setMonth(current => { const date = new Date(current.year, current.month + amount, 1); return { year: date.getFullYear(), month: date.getMonth() }; }); }

  const late = summary?.daysUntilNext != null && summary.daysUntilNext < 0;
  const stat = (value, unit, labelText) => <View style={styles.stat}><Text style={styles.statValue}>{value ?? "–"}<Text style={styles.statUnit}>{value != null ? ` ${value === 1 ? unit.replace(/s$/, "") : unit}` : ""}</Text></Text><Text style={styles.statLabel}>{labelText}</Text></View>;

  return <Screen navigation={navigation} title="Ciclo menstrual" subtitle={personName} fab={{ label: "Registrar menstruação", onPress: () => open(null) }}>
    {loading && !data.records.length ? <Loading /> : null}
    <ErrorText>{error}</ErrorText>
    {!loading && !data.records.length && !error ? <Card><Empty icon="water-outline" title="Acompanhe seu ciclo" text="Registre o primeiro dia de cada menstruação. Com dois registros, o MEDSCAN estima o próximo ciclo e mostra como ele varia." action={<PrimaryButton title="Registrar menstruação" icon="plus" onPress={() => open(null)} color={pink} />} /></Card> : null}

    {summary?.lastStart ? <View style={[styles.hero, { backgroundColor: `${pink}14`, borderColor: `${pink}33` }]}>
      <View style={[styles.ring, { borderColor: pink }]}><Text style={[styles.ringSmall, { color: pink }]}>DIA</Text><Text style={[styles.ringValue, { color: pink }]}>{summary.cycleDay}</Text><Text style={styles.ringCaption}>do ciclo</Text></View>
      <View style={{ flex: 1, gap: 6 }}>
        {summary.nextStart ? <>
          <Text style={styles.heroLabel}>{late ? "Menstruação prevista para" : "Próxima menstruação"}</Text>
          <Text style={styles.heroTitle}>{late ? `${longDay(summary.nextStart)}` : summary.daysUntilNext === 0 ? "Hoje" : summary.daysUntilNext === 1 ? "Amanhã" : `Em ${summary.daysUntilNext} dias`}</Text>
          <Text style={styles.muted}>{late ? `Atraso de ${-summary.daysUntilNext} ${summary.daysUntilNext === -1 ? "dia" : "dias"} em relação à média.` : `Por volta de ${longDay(summary.nextStart)}`}</Text>
        </> : <>
          <Text style={styles.heroLabel}>Última menstruação</Text>
          <Text style={styles.heroTitle}>{longDay(summary.lastStart)}</Text>
          <Text style={styles.muted}>Registre mais um ciclo para ver a previsão.</Text>
        </>}
      </View>
    </View> : null}

    {summary?.lastStart ? <Card style={styles.stats} padded={false}>
      {stat(summary.averageCycle, "dias", "Ciclo médio")}
      <View style={styles.statDivider} />
      {stat(summary.averagePeriod, "dias", "Menstruação")}
      <View style={styles.statDivider} />
      {stat(summary.variation, "dias", "Variação")}
    </Card> : null}

    {data.records.length ? <Card>
      <View style={styles.monthHead}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => shift(-1)} style={styles.monthButton}><MaterialCommunityIcons name="chevron-left" size={22} color={colors.text} /></TouchableOpacity>
        <Text style={styles.monthTitle}>{MONTH_NAMES[month.month]} {month.year}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => shift(1)} style={styles.monthButton}><MaterialCommunityIcons name="chevron-right" size={22} color={colors.text} /></TouchableOpacity>
      </View>
      <View style={styles.week}>{WEEK.map((day, index) => <Text key={index} style={styles.weekDay}>{day}</Text>)}</View>
      <View style={styles.grid}>{grid.map(cell => {
        const mark = marks[cell.day];
        const isToday = cell.day === today;
        return <TouchableOpacity key={cell.day} accessibilityRole="button" accessibilityLabel={`${shortDay(cell.day)}${mark === "period" ? ", menstruação" : mark === "predicted" ? ", previsão de menstruação" : mark === "fertile" ? ", janela fértil estimada" : ""}`} onPress={() => cell.day <= today ? open(data.records.find(record => record.startDate <= cell.day && (record.endDate || record.startDate) >= cell.day), cell.day) : null} style={styles.cell}>
          <View style={[styles.dayDot, mark === "period" && { backgroundColor: pink }, mark === "predicted" && { borderWidth: 1.5, borderColor: pink, borderStyle: "dashed" }, mark === "fertile" && { backgroundColor: `${colors.purple}22` }, isToday && !mark && { borderWidth: 1.5, borderColor: colors.primary }]}>
            <Text style={[styles.dayText, !cell.inMonth && { opacity: 0.35 }, mark === "period" && { color: "#FFFFFF", fontWeight: "800" }, mark === "fertile" && { color: colors.purple, fontWeight: "700" }, isToday && { fontWeight: "800" }]}>{cell.date}</Text>
          </View>
        </TouchableOpacity>;
      })}</View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: pink }]} /><Text style={styles.legendText}>Menstruação</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { borderWidth: 1.5, borderColor: pink, borderStyle: "dashed" }]} /><Text style={styles.legendText}>Previsão</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: `${colors.purple}33` }]} /><Text style={styles.legendText}>Janela fértil estimada</Text></View>
      </View>
    </Card> : null}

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
  hero: { flexDirection: "row", alignItems: "center", gap: 18, padding: 18, borderRadius: 24, borderWidth: 1 },
  ring: { width: 104, height: 104, borderRadius: 52, borderWidth: 6, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  ringSmall: { fontFamily, fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  ringValue: { fontFamily, fontSize: 36, fontWeight: "800", lineHeight: 40 },
  ringCaption: { fontFamily, fontSize: 11, color: colors.textMuted },
  heroLabel: { fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.8 },
  heroTitle: { fontFamily, fontSize: 24, fontWeight: "800", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19, fontWeight: "400" },
  stats: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
  stat: { flex: 1, alignItems: "center", gap: 3 },
  statValue: { fontFamily, fontSize: 22, fontWeight: "800", color: colors.text },
  statUnit: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  statLabel: { fontFamily, fontSize: 12, color: colors.textMuted },
  statDivider: { width: 1, alignSelf: "stretch", backgroundColor: colors.border },
  monthHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  monthButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  monthTitle: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text },
  week: { flexDirection: "row" },
  weekDay: { flex: 1, textAlign: "center", fontFamily, fontSize: 12, fontWeight: "700", color: colors.textMuted, paddingVertical: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, alignItems: "center", paddingVertical: 3 },
  dayDot: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  dayText: { fontFamily, fontSize: 14, color: colors.text },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 12, justifyContent: "center" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { fontFamily, fontSize: 12, color: colors.textMuted },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  historyIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text }
});
