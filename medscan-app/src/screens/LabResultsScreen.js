import Columns from "../components/Columns";
import React, { useCallback, useMemo, useState, useEffect } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import LineChart from "../components/LineChart";
import { Card, Empty, ErrorText, Field, Footnote, Loading, Pill, PrimaryButton, Screen, SectionLabel, Sheet } from "../components/HealthUi";
import { brDate, isoDay, longDay, parseBrDate, shortDay } from "../utils/healthDates";
import { formatNumber, parseNumber, referenceLabel, suggestExams } from "../utils/labCatalog";
import { changesSummary, compareTwo, demoLabData } from "../utils/labComparison";
import ExamTabs from "../components/ExamTabs";
import usePersonName from "../utils/usePersonName";

const BLUE = "#4F7FC0", BLUE_DARK = "#8FB5E8";
const time = day => new Date(`${day}T12:00:00`).getTime();

function Spark({ points, color }) {
  if (points.length < 2) return null;
  const values = points.map(point => point.value), min = Math.min(...values), max = Math.max(...values);
  const path = points.map((point, index) => `${index ? "L" : "M"}${(index / (points.length - 1) * 64).toFixed(1)},${(22 - (max === min ? 0.5 : (point.value - min) / (max - min)) * 20).toFixed(1)}`).join(" ");
  return <Svg width={66} height={24}><Path d={path} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

function Change({ group, compact }) {
  const { colors, styles } = useAppTheme(createStyles);
  if (group.change == null) return group.unitMismatch ? <Text style={styles.muted}>Unidades diferentes, sem comparação</Text> : null;
  if (group.change === 0) return <Text style={styles.muted}>Igual ao anterior</Text>;
  const up = group.change > 0;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
    <MaterialCommunityIcons name={up ? "arrow-top-right" : "arrow-bottom-right"} size={15} color={colors.text} />
    <Text style={styles.change}>{up ? "+" : "−"}{formatNumber(Math.abs(group.change))}{group.changePercent != null ? ` (${up ? "+" : "−"}${formatNumber(Math.abs(group.changePercent))}%)` : ""}{compact ? "" : ` desde ${shortDay(group.previous.date)}`}</Text>
  </View>;
}

function OutsidePill({ outside }) {
  const { colors } = useAppTheme();
  if (!outside) return null;
  return <Pill label={outside === "above" ? "Acima da referência do laudo" : "Abaixo da referência do laudo"} color={colors.alertText} icon="information-outline" />;
}

function StatusPill({ status }) {
  const { colors } = useAppTheme();
  if (!status) return null;
  return <Pill label={{ above: "Acima da faixa", below: "Abaixo da faixa", inside: "Dentro da faixa" }[status]} color={status === "inside" ? colors.successText : colors.alertText} icon={status === "inside" ? "check-circle-outline" : "information-outline"} />;
}

// Previous result next to the latest one, with what changed in one sentence.
function BeforeNow({ comparison }) {
  const { colors, styles } = useAppTheme(createStyles);
  const cell = (label, item) => <View style={styles.bnCell}>
    <Text style={styles.compareLabel}>{label}</Text>
    <Text style={styles.compareValue}>{formatNumber(item.value)} <Text style={styles.rowUnit}>{item.unit}</Text></Text>
    <Text style={styles.muted}>{shortDay(item.date)} {item.date.slice(0, 4)}</Text>
    <StatusPill status={item.status} />
  </View>;
  return <Card style={{ gap: 14 }}>
    <Text style={styles.panelTitle}>O que mudou desde o exame anterior</Text>
    <View style={styles.bnRow}>{cell("ANTES", comparison.before)}<MaterialCommunityIcons name="arrow-right" size={22} color={colors.textMuted} />{cell("AGORA", comparison.now)}</View>
    <View style={[styles.sentence, comparison.crossed === "back" && { backgroundColor: colors.successLight }, comparison.crossed === "left" && { backgroundColor: colors.alertSurface }]}>
      <MaterialCommunityIcons name={comparison.change > 0 ? "trending-up" : comparison.change < 0 ? "trending-down" : "trending-neutral"} size={20} color={comparison.crossed === "left" ? colors.alertText : colors.primary} />
      <Text style={[styles.sentenceText, comparison.crossed === "left" && { color: colors.alertText }]}>{comparison.sentence}</Text>
    </View>
    {comparison.reference ? <Text style={styles.hint}>Referência do laudo mais recente: {comparison.reference} {comparison.now.unit}</Text> : null}
  </Card>;
}

function DemoBanner({ onExit }) {
  const { colors, styles } = useAppTheme(createStyles);
  return <View style={styles.demo} accessibilityRole="summary">
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Pill label="EXEMPLO" color={colors.alertText} icon="flask-outline" /><Text style={styles.demoTitle}>Dados fictícios</Text></View>
    <Text style={styles.muted}>Estes resultados são inventados para mostrar como a comparação funciona. Nada aqui está salvo na sua conta nem aparece no seu prontuário.</Text>
    <PrimaryButton title="Sair do exemplo" icon="close" variant="soft" onPress={onExit} />
  </View>;
}

const emptyForm = (date = isoDay(), lab = "") => ({ name: "", value: "", unit: "", min: "", max: "", date: brDate(date), lab, notes: "" });

export default function LabResultsScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const personId = route.params?.personId || "self";
  const selected = route.params?.exam || null;
  // Demo mode: fictional results kept in memory only, read-only.
  const demo = Boolean(route.params?.demo);
  const personName = usePersonName(personId);
  const blue = isDark ? BLUE_DARK : BLUE;
  const [data, setData] = useState({ records: [], summary: { groups: [] } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  // The "Arquivos" tab only exists when the server can keep files.
  const [filesEnabled, setFilesEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    api.get("/exam-files?only=status").then(response => active && setFilesEnabled(response.data?.enabled === true)).catch(() => {});
    return () => { active = false; };
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (demo) { setData(demoLabData()); setError(""); setLoading(false); return () => { active = false; }; }
    setLoading(true); setError("");
    api.get(`/health/labs?personId=${encodeURIComponent(personId)}`)
      .then(response => active && setData(response.data))
      .catch(() => active && setError("Não foi possível carregar os exames. Verifique a conexão e tente de novo."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [personId, revision, demo]));
  const exitDemo = () => { setData({ records: [], summary: { groups: [] } }); setRevision(value => value + 1); navigation.setParams({ demo: undefined, exam: undefined }); };
  const openDemo = () => navigation.setParams({ demo: true, exam: undefined });

  const groups = data.summary?.groups || [];
  const group = selected ? groups.find(item => item.key === selected) : null;
  const changes = useMemo(() => changesSummary(groups), [groups]);
  const visible = useMemo(() => { const text = query.trim().toLowerCase(); return text ? groups.filter(item => item.name.toLowerCase().includes(text)) : groups; }, [groups, query]);
  const suggestions = useMemo(() => form && !form.id ? suggestExams(form.name, groups.map(item => ({ name: item.name, unit: item.unit }))) : [], [form?.name, groups]);

  function openNew(preset) { setFormError(""); setSavedCount(0); setForm({ ...emptyForm(), ...(preset ? { name: preset.name, unit: preset.unit || "", min: preset.referenceMin != null ? String(preset.referenceMin).replace(".", ",") : "", max: preset.referenceMax != null ? String(preset.referenceMax).replace(".", ",") : "" } : {}) }); }
  // The "+" button in the tab bar opens the form straight away.
  useEffect(() => {
    if (!route.params?.newRecord) return;
    openNew();
    const file = route.params.fromFile;
    if (file) setForm({ ...emptyForm(file.date, file.lab || ""), file });
    navigation.setParams({ newRecord: undefined, fromFile: undefined });
  }, [route.params?.newRecord]);
  function openEdit(record) {
    if (demo) return; setFormError(""); setSavedCount(0); setForm({ id: record._id, name: record.name, value: String(record.value).replace(".", ","), unit: record.unit || "", min: record.referenceMin != null ? String(record.referenceMin).replace(".", ",") : "", max: record.referenceMax != null ? String(record.referenceMax).replace(".", ",") : "", date: brDate(record.date), lab: record.lab || "", notes: record.notes || "" }); }
  async function save(another) {
    let date;
    try { date = parseBrDate(form.date); } catch (failure) { setFormError(failure.message); return; }
    if (!form.name.trim()) { setFormError("Informe o nome do exame, como aparece no laudo."); return; }
    const value = parseNumber(form.value);
    if (value == null) { setFormError("Informe o resultado em números, como 5,9."); return; }
    const referenceMin = form.min.trim() ? parseNumber(form.min) : null, referenceMax = form.max.trim() ? parseNumber(form.max) : null;
    if ((form.min.trim() && referenceMin == null) || (form.max.trim() && referenceMax == null)) { setFormError("A referência precisa ser um número. Deixe em branco se o laudo não traz."); return; }
    setSaving(true); setFormError("");
    try {
      const body = { name: form.name.trim(), value, unit: form.unit.trim(), referenceMin, referenceMax, date, lab: form.lab.trim(), notes: form.notes.trim(), monitoredPersonId: personId, today: isoDay(), ...(form.file ? { examFileId: form.file.id } : {}) };
      if (form.id) await api.patch(`/health/labs/${form.id}`, body); else await api.post("/health/labs", body);
      setRevision(value => value + 1);
      if (another) { setSavedCount(count => count + 1); setForm({ ...emptyForm(date, form.lab), file: form.file }); } else setForm(null);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível salvar. Tente de novo."); }
    finally { setSaving(false); }
  }
  async function remove() {
    setSaving(true);
    try { await api.delete(`/health/labs/${form.id}`); setForm(null); setRevision(value => value + 1); }
    catch (_) { setFormError("Não foi possível apagar. Tente de novo."); }
    finally { setSaving(false); }
  }

  const sheet = <Sheet visible={Boolean(form)} title={form?.id ? "Editar resultado" : "Adicionar resultado"} onClose={() => setForm(null)} busy={saving} footer={<>
    <ErrorText>{formError}</ErrorText>
    {savedCount ? <Text style={[styles.muted, { color: colors.successText }]}>{savedCount} {savedCount === 1 ? "resultado salvo" : "resultados salvos"} deste laudo.</Text> : null}
    <PrimaryButton title="Salvar" loading={saving} onPress={() => save(false)} />
    {form && !form.id ? <PrimaryButton title="Salvar e adicionar outro" variant="soft" disabled={saving} onPress={() => save(true)} /> : null}
    {form?.id ? <PrimaryButton title="Apagar resultado" variant="soft" color={colors.danger} disabled={saving} onPress={remove} /> : null}
  </>}>
    {form ? <>
      {form.file ? <Text style={styles.muted}>Digite os valores que aparecem em “{form.file.name}”, de {longDay(form.file.date)}.</Text> : null}
      <Field label="Exame" value={form.name} onChangeText={name => setForm({ ...form, name })} placeholder="Ex.: Hemoglobina glicada" maxLength={120} />
      {!form.id && suggestions.length && !suggestions.some(item => item.name === form.name) ? <View style={styles.suggestions}>{suggestions.map(item => <TouchableOpacity key={item.name} accessibilityRole="button" onPress={() => setForm({ ...form, name: item.name, unit: form.unit || item.unit || "" })} style={styles.suggestion}><Text style={styles.suggestionText}>{item.name}</Text></TouchableOpacity>)}</View> : null}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field style={{ flex: 1.2 }} label="Resultado" value={form.value} onChangeText={value => setForm({ ...form, value })} placeholder="0,0" keyboardType="decimal-pad" maxLength={14} />
        <Field style={{ flex: 1 }} label="Unidade" value={form.unit} onChangeText={unit => setForm({ ...form, unit })} placeholder="mg/dL" autoCapitalize="none" maxLength={30} />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Valor de referência do laudo</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Field style={{ flex: 1 }} value={form.min} onChangeText={min => setForm({ ...form, min })} placeholder="Mínimo" keyboardType="decimal-pad" maxLength={14} />
          <Field style={{ flex: 1 }} value={form.max} onChangeText={max => setForm({ ...form, max })} placeholder="Máximo" keyboardType="decimal-pad" maxLength={14} />
        </View>
        <Text style={styles.hint}>Opcional. Copie do seu laudo: cada laboratório usa a própria faixa.</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field style={{ flex: 1 }} label="Data da coleta" value={form.date} onChangeText={date => setForm({ ...form, date })} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
        <Field style={{ flex: 1 }} label="Laboratório" value={form.lab} onChangeText={lab => setForm({ ...form, lab })} placeholder="Opcional" maxLength={120} />
      </View>
      <Field label="Observações" value={form.notes} onChangeText={notes => setForm({ ...form, notes })} placeholder="Opcional" multiline maxLength={1000} />
    </> : null}
  </Sheet>;

  if (selected) {
    const records = data.records.filter(record => record.key === selected);
    const first = group?.points[0], latest = group?.latest;
    return <Screen navigation={navigation} title={group?.name || "Exame"} subtitle={personName} onBack={() => navigation.setParams({ exam: undefined })} fab={group && !demo ? { label: `Adicionar resultado de ${group.name}`, text: "Novo resultado", onPress: () => openNew(group.latest) } : null}>
      {demo ? <DemoBanner onExit={exitDemo} /> : null}
      {loading && !group ? <Loading /> : null}
      <ErrorText>{error}</ErrorText>
      {group ? <><Columns left={<>
        <View style={styles.hero}>
          <Text style={styles.heroValue}>{formatNumber(latest.value)} <Text style={styles.heroUnit}>{latest.unit}</Text></Text>
          <Text style={styles.muted}>Último resultado · {longDay(latest.date)}{latest.lab ? ` · ${latest.lab}` : ""}</Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center" }}><Change group={group} /></View>
          <View style={{ alignItems: "center" }}><OutsidePill outside={group.outside} /></View>
        </View>
        {compareTwo(group) ? <BeforeNow comparison={compareTwo(group)} /> : null}
        <Card>
          <Text style={styles.panelTitle}>Evolução</Text>
          {group.points.length > 1 ? <LineChart points={group.points.map(point => ({ x: time(point.date), y: point.value }))} color={blue} band={latest.referenceMin != null || latest.referenceMax != null ? { min: latest.referenceMin, max: latest.referenceMax } : null} accessibilityLabel={`Gráfico de ${group.name} com ${group.points.length} resultados`} /> : <Text style={[styles.muted, { paddingVertical: 24, textAlign: "center" }]}>Adicione outro resultado deste exame para ver a evolução.</Text>}
        </Card>
        {group.points.length > 2 ? <Card style={styles.compare}>
          <View style={styles.compareCell}><Text style={styles.compareLabel}>PRIMEIRO</Text><Text style={styles.compareValue}>{formatNumber(first.value)}</Text><Text style={styles.muted}>{shortDay(first.date)} {first.date.slice(0, 4)}</Text></View>
          <MaterialCommunityIcons name="arrow-right" size={22} color={colors.textMuted} />
          <View style={styles.compareCell}><Text style={styles.compareLabel}>ÚLTIMO</Text><Text style={styles.compareValue}>{formatNumber(latest.value)}</Text><Text style={styles.muted}>{shortDay(latest.date)} {latest.date.slice(0, 4)}</Text></View>
        </Card> : null}
        </>} right={<>
        <SectionLabel>TODOS OS RESULTADOS</SectionLabel>
        <Card padded={false}>{records.map((record, index) => <TouchableOpacity key={record._id} disabled={demo} accessibilityRole="button" accessibilityLabel={`Editar resultado de ${brDate(record.date)}`} onPress={() => openEdit(record)} style={[styles.row, index > 0 && styles.divider]}>
          <View style={{ flex: 1, gap: 2 }}><Text style={styles.rowValue}>{formatNumber(record.value)} <Text style={styles.rowUnit}>{record.unit}</Text></Text><Text style={styles.muted}>{longDay(record.date)}{record.lab ? ` · ${record.lab}` : ""}</Text>{record.referenceMin != null || record.referenceMax != null ? <Text style={styles.muted}>Referência do laudo: {referenceLabel(record.referenceMin, record.referenceMax)}</Text> : null}</View>
          {demo ? null : <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.textMuted} />}
        </TouchableOpacity>)}</Card>
        <Footnote>Valores digitados a partir dos seus laudos. Uma mudança entre resultados não indica, sozinha, um problema de saúde. Leve os laudos originais à consulta.</Footnote>
        </>} /></> : !loading ? <Empty icon="file-search-outline" title="Exame não encontrado" text="Ele pode ter sido apagado." /> : null}
      {sheet}
    </Screen>;
  }

  return <Screen navigation={navigation} title="Exames ao longo do tempo" subtitle={demo ? "Exemplo" : personName} fab={demo ? null : { label: "Adicionar resultado de exame", text: "Adicionar", onPress: () => openNew() }}>
    {filesEnabled && !demo ? <ExamTabs active="results" onChange={() => navigation.replace("ExamFiles", { personId })} /> : null}
    {demo ? <DemoBanner onExit={exitDemo} /> : null}
    <ErrorText>{error}</ErrorText>
    {loading && !groups.length ? <Loading /> : null}
    {!loading && !groups.length && !error ? <Card><Empty icon="chart-timeline-variant" title="Compare seus exames" text="Digite os resultados dos seus laudos (glicose, colesterol, TSH…). A cada novo exame, você vê o que subiu, o que caiu e a evolução em gráfico." action={<View style={{ gap: 10, alignSelf: "stretch" }}><PrimaryButton title="Adicionar primeiro resultado" icon="plus" onPress={() => openNew()} /><PrimaryButton title="Ver um exemplo" icon="eye-outline" variant="soft" onPress={openDemo} /></View>} /></Card> : null}
    <Columns ratio={1} left={changes.length ? <>
    {changes.length ? <SectionLabel>O QUE MUDOU NO ÚLTIMO EXAME</SectionLabel> : null}
    {changes.length ? <Card padded={false}>{changes.slice(0, 4).map(({ group: item, comparison }, index) => <TouchableOpacity key={item.key} accessibilityRole="button" onPress={() => navigation.setParams({ exam: item.key })} style={[styles.change2, index > 0 && styles.divider]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.changeValues}>{formatNumber(comparison.before.value)} <MaterialCommunityIcons name="arrow-right" size={14} color={colors.textMuted} /> {formatNumber(comparison.now.value)} <Text style={styles.rowUnit}>{item.unit}</Text></Text>
        <Text style={[styles.muted, comparison.crossed === "left" && { color: colors.alertText }, comparison.crossed === "back" && { color: colors.successText }]}>{comparison.sentence}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </TouchableOpacity>)}</Card> : null}
    </> : null} right={<>
    {groups.length > 4 ? <View style={styles.search}><MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} /><TextInput accessibilityLabel="Buscar exame" value={query} onChangeText={setQuery} placeholder="Buscar exame" placeholderTextColor={colors.textMuted} style={styles.searchInput} /></View> : null}
    {groups.length ? <SectionLabel>{visible.length} {visible.length === 1 ? "EXAME" : "EXAMES"}</SectionLabel> : null}
    {visible.length ? <Card padded={false}>{visible.map((item, index) => <TouchableOpacity key={item.key} accessibilityRole="button" onPress={() => navigation.setParams({ exam: item.key })} style={[styles.row, index > 0 && styles.divider]}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.rowValue}>{formatNumber(item.latest.value)} <Text style={styles.rowUnit}>{item.unit}</Text></Text>
        <Text style={styles.muted}>{longDay(item.latest.date)} · {item.count} {item.count === 1 ? "resultado" : "resultados"}</Text>
        {item.previous ? <Change group={item} compact /> : null}
        <OutsidePill outside={item.outside} />
      </View>
      <Spark points={item.points} color={blue} />
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </TouchableOpacity>)}</Card> : null}
    </>} />
    {groups.length ? <Footnote>“Acima” ou “abaixo” compara com a faixa que você copiou do próprio laudo. Quem interpreta o resultado é o profissional de saúde.</Footnote> : null}
    {groups.length && !demo ? <TouchableOpacity accessibilityRole="button" onPress={openDemo} style={styles.demoLink}><Text style={styles.demoLinkText}>Ver um exemplo de comparação</Text></TouchableOpacity> : null}
    {sheet}
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  change: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.text },
  hero: { alignItems: "center", gap: 8, paddingVertical: 8 },
  heroValue: { fontFamily, fontSize: 44, fontWeight: "800", color: colors.text, letterSpacing: -1 },
  heroUnit: { fontSize: 16, fontWeight: "600", color: colors.textMuted },
  panelTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 8 },
  compare: { flexDirection: "row", alignItems: "center", justifyContent: "space-around" },
  bnRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", gap: 8 },
  bnCell: { flex: 1, alignItems: "center", gap: 4 },
  sentence: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.background },
  sentenceText: { flex: 1, fontFamily, fontSize: 14, fontWeight: "600", lineHeight: 20, color: colors.text },
  change2: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  changeValues: { fontFamily, fontSize: 16, fontWeight: "800", color: colors.text },
  demo: { gap: 10, padding: 16, borderRadius: 20, backgroundColor: colors.alertSurface, borderWidth: 1, borderColor: colors.alertBorder },
  demoTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  demoLink: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  demoLinkText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },
  compareCell: { alignItems: "center", gap: 2 },
  compareLabel: { fontFamily, fontSize: 11, fontWeight: "700", letterSpacing: 1.1, color: colors.textMuted },
  compareValue: { fontFamily, fontSize: 24, fontWeight: "800", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  rowValue: { fontFamily, fontSize: 19, fontWeight: "800", color: colors.text },
  rowUnit: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  search: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontFamily, fontSize: 15, color: colors.text, paddingVertical: 11 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -8 },
  suggestion: { backgroundColor: colors.primaryLight, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  suggestionText: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.primary }
});
