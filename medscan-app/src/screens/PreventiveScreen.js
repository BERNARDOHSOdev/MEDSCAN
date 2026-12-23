// "Exames preventivos em dia": what is late, what is missing and what is fine,
// with "Já fiz" to note a date and "Como marcar" with the words to say.
import React, { useCallback, useMemo, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import BodyForm from "../components/BodyForm";
import BottomTab from "../components/BottomTab";
import { CircleButton, HeroBackground, PALETTE, RoundIcon, SectionTitle, heroShadow, softShadow } from "../components/IosKit";
import { Chips, ErrorText, Field, Loading, PrimaryButton, Sheet } from "../components/HealthUi";
import { PreventiveRing, StatusTag } from "../components/PreventiveParts";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { maskDate } from "../utils/formMasks";
import { brDate, isoDay, longDay, parseBrDate } from "../utils/healthDates";
import { itemSentence, monthYear, preventiveOverview, preventiveSentence } from "../utils/preventiveExams";
import { desktopPage, desktopWide, useDesktop } from "../utils/responsive";

export default function PreventiveScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
  const { user, token } = useAuth();
  const personId = route.params?.personId || "self";
  const today = isoDay();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [sheet, setSheet] = useState(null);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token) return undefined;
    setError("");
    const person = encodeURIComponent(personId);
    Promise.all([
      api.get("/profile"), api.get(`/health/preventive?personId=${person}`),
      // Only used to suggest a date, so the panel opens without them too.
      api.get(`/health/labs?personId=${person}`).then(response => response.data?.records || []).catch(() => []),
      api.get("/exam-files").then(response => (response.data?.files || []).filter(file => file.monitoredPersonId === personId)).catch(() => [])
    ]).then(([profile, preventive, labs, files]) => {
      if (!active) return;
      const found = personId === "self" ? { ...profile.data.user, id: "self" } : (profile.data.profile?.relatives || []).find(item => item.id === personId);
      if (!found) { setError("Familiar não encontrado."); return; }
      setData({ person: found, records: preventive.data?.records || [], sources: [...files, ...labs] });
    }).catch(() => { if (active) setError("Não foi possível carregar os exames. Verifique a conexão e tente de novo."); });
    return () => { active = false; };
  }, [token, personId, revision]));

  const overview = useMemo(() => data ? preventiveOverview({ ...data, today }) : null, [data, today]);
  const person = data?.person;
  const item = sheet ? overview?.items.find(entry => entry.exam.id === sheet.exam) : null;
  const close = () => { setSheet(null); setForm(null); setFormError(""); };
  const show = (type, entry) => { setFormError(""); setForm(null); setSheet({ type, exam: entry.exam.id }); };

  function openForm(entry, record) {
    const { exam, found } = entry;
    setFormError("");
    setForm(record
      ? { id: record._id, date: brDate(record.date), nextDate: record.nextDate ? brDate(record.nextDate) : "", result: record.followsRule ? "normal" : "other" }
      : { date: found ? brDate(found.date) : "", nextDate: "", result: "", found });
    setSheet({ type: "form", exam: exam.id });
  }
  async function save() {
    const { exam } = item;
    if (exam.results && !form.result) { setFormError("Marque o resultado. Ele define quando repetir."); return; }
    let date, nextDate = "";
    try { date = parseBrDate(form.date); if (form.nextDate.trim()) nextDate = parseBrDate(form.nextDate); } catch (failure) { setFormError(failure.message); return; }
    setSaving(true); setFormError("");
    try {
      const body = { exam: exam.id, date, nextDate, followsRule: Boolean(exam.results) && form.result === "normal", today, monitoredPersonId: personId };
      if (form.id) await api.patch(`/health/preventive/${form.id}`, body); else await api.post("/health/preventive", body);
      close(); setRevision(value => value + 1);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível salvar. Tente de novo."); }
    finally { setSaving(false); }
  }
  async function remove() {
    setSaving(true); setFormError("");
    try { await api.delete(`/health/preventive/${form.id}`); close(); setRevision(value => value + 1); }
    catch { setFormError("Não foi possível apagar. Tente de novo."); }
    finally { setSaving(false); }
  }

  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("History");
  const by = statuses => (overview?.items || []).filter(entry => statuses.includes(entry.status));
  const pending = by(["late", "todo"]), ask = by(["ask"]), fine = by(["ok"]);

  const pendingCard = entry => <View key={entry.exam.id} style={styles.card}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${entry.exam.name}, ver detalhes`} onPress={() => show("info", entry)} style={styles.cardHead}>
      <RoundIcon name={entry.exam.icon} color={colors.primary} size={46} iconSize={22} />
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text style={styles.itemTitle}>{entry.exam.name}</Text>
        <Text style={styles.itemText}>{itemSentence(entry)}</Text>
        <StatusTag status={entry.status} />
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </TouchableOpacity>
    {entry.found ? <Text style={styles.found}>Achamos um de {longDay(entry.found.date)} nos seus exames. Toque em Já fiz para confirmar.</Text> : null}
    <View style={styles.actions}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Já fiz: ${entry.exam.name}`} onPress={() => openForm(entry)} style={styles.action}>
        <LinearGradient colors={[pal.deepB, pal.deepA]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.actionFill}><Text style={styles.actionText}>Já fiz</Text></LinearGradient>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Como marcar: ${entry.exam.name}`} onPress={() => show("how", entry)} style={[styles.action, styles.actionFill, { backgroundColor: colors.primaryLight }]}><Text style={[styles.actionText, { color: colors.primary }]}>Como marcar</Text></TouchableOpacity>
    </View>
  </View>;
  const list = entries => <View style={styles.list}>{entries.map((entry, index) => <TouchableOpacity key={entry.exam.id} accessibilityRole="button" accessibilityLabel={`${entry.exam.name}, ${itemSentence(entry)}`} onPress={() => show("info", entry)} style={[styles.row, index > 0 && styles.divider]}>
    <RoundIcon name={entry.exam.icon} color={colors.primary} size={46} iconSize={22} />
    <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.itemTitle}>{entry.exam.name}</Text><Text style={styles.itemText}>{itemSentence(entry)}</Text></View>
    <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
  </TouchableOpacity>)}</View>;

  const info = item && sheet.type === "info" ? <>
    <StatusTag status={item.status} />
    {item.found ? <Text style={styles.body}>Achamos um de {longDay(item.found.date)} nos seus exames. Toque em Registrar exame para confirmar.</Text> : null}
    <View>{[["Último exame", item.last ? longDay(item.last.date) : "Nenhum registrado"],
      ["Repetir em", item.due ? monthYear(item.due) : item.last ? "Combine a data com o seu médico" : "Depois do primeiro exame"],
      ["De onde vem o prazo", item.last?.nextDate ? "Data que você anotou, combinada com o seu médico." : item.exam.rule]
    ].map(([label, value]) => <View key={label} style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.factValue}>{value}</Text></View>)}</View>
    {item.exam.url && !item.last?.nextDate ? <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(item.exam.url)} style={styles.link}><Text style={styles.linkText}>Ver a fonte</Text></TouchableOpacity> : null}
    {item.history.length ? <View style={{ gap: 6 }}><Text style={styles.factLabel}>Toque numa data para corrigir</Text><View style={styles.dates}>{item.history.slice(0, 8).map(record => <TouchableOpacity key={record._id} accessibilityRole="button" accessibilityLabel={`Corrigir exame de ${longDay(record.date)}`} onPress={() => openForm(item, record)} style={styles.date}><MaterialCommunityIcons name="pencil-outline" size={15} color={colors.primary} /><Text style={styles.dateText}>{longDay(record.date)}</Text></TouchableOpacity>)}</View></View> : null}
  </> : null;
  const how = item && sheet.type === "how" ? <>
    <Text style={styles.body}>Procure a unidade de saúde (UBS) ou a clínica do seu plano. Leve um documento e o Cartão SUS ou a carteirinha.</Text>
    <View style={styles.say}><Text style={styles.sayText}>Você pode dizer:</Text><Text style={[styles.sayText, { fontWeight: "700" }]}>“Quero marcar {item.exam.ask}.”</Text></View>
  </> : null;
  const formBody = item && form ? <>
    {form.found && !form.id ? <Text style={styles.body}>Data tirada de “{form.found.name}”, dos seus exames. Confira antes de salvar.</Text> : null}
    <View style={{ gap: 8 }}>
      <Field label="Quando você fez" value={form.date} onChangeText={text => setForm({ ...form, date: maskDate(text) })} placeholder="dd/mm/aaaa" keyboardType="number-pad" maxLength={10} editable={!saving} />
      <TouchableOpacity accessibilityRole="button" onPress={() => setForm({ ...form, date: brDate(today) })} style={styles.link}><Text style={styles.linkText}>Foi hoje</Text></TouchableOpacity>
    </View>
    {item.exam.results ? <View style={{ gap: 8 }}><Text style={styles.factLabel}>Resultado</Text><Chips options={item.exam.results} value={form.result} onChange={result => setForm({ ...form, result })} /></View> : null}
    <Field label="Quando repetir, segundo o seu médico" value={form.nextDate} onChangeText={text => setForm({ ...form, nextDate: maskDate(text) })} placeholder="dd/mm/aaaa" keyboardType="number-pad" maxLength={10} editable={!saving}
      hint={item.exam.results && form.result === "normal" ? "Opcional. Em branco, vale o prazo do Ministério da Saúde." : "Opcional. Em branco, o exame fica como Ver com o médico."} />
  </> : null;
  const title = !item ? "" : sheet.type === "how" ? "Como marcar" : sheet.type === "form" ? `${form?.id ? "Corrigir" : "Registrar"}: ${item.exam.name}` : item.exam.name;

  return <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[styles.content, desktop && desktopWide, desktop && { maxWidth: 780 }]}>
      <View style={styles.top}><CircleButton icon="arrow-left" label="Voltar" onPress={back} colors={colors} /><Text style={styles.topTitle} numberOfLines={1}>{personId !== "self" && person ? person.name : "Prontuário"}</Text><View style={{ width: 44 }} /></View>
      <View style={[styles.hero, heroShadow]}>
        <HeroBackground pal={pal} />
        <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={styles.heroTitle}>{"Exames preventivos em\u00A0dia"}</Text>{overview ? <Text style={styles.heroText}>{preventiveSentence(overview)}</Text> : null}</View>
        {overview?.total ? <PreventiveRing overview={overview} /> : null}
      </View>
      {!token ? <PrimaryButton title="Entrar na minha conta" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} /> : null}
      <ErrorText>{error}</ErrorText>
      {error ? <PrimaryButton title="Tentar de novo" variant="soft" onPress={() => setRevision(value => value + 1)} /> : null}
      {token && !data && !error ? <Loading /> : null}

      {overview?.missing.length ? <View style={[styles.card, { gap: 14 }]}>
        <Text style={styles.itemTitle}>{overview.missing.length > 1 ? "Falta a data de nascimento e o sexo" : overview.missing[0] === "sex" ? "Falta o sexo biológico" : "Falta a data de nascimento"}</Text>
        <Text style={styles.itemText}>A lista de exames muda com a idade e o sexo biológico.</Text>
        <BodyForm key={overview.missing.join()} person={{ ...person, id: personId }} only={overview.missing} onSaved={() => setRevision(value => value + 1)} />
      </View> : null}
      {pending.length ? <SectionTitle title="Precisam de atenção" colors={colors} /> : null}
      {pending.map(pendingCard)}
      {ask.length ? <><SectionTitle title="Ver com o médico" colors={colors} />{list(ask)}</> : null}
      {fine.length ? <><SectionTitle title="Em dia" colors={colors} />{list(fine)}</> : null}

      {overview && !overview.missing.length ? <View style={styles.fine}>
        {person.sex === "na" ? <Text style={styles.fineText}>Mamografia, colo do útero e próstata só aparecem quando o sexo biológico está informado no perfil.</Text> : null}
        {person.sex === "male" && overview.age >= 45 && overview.age < 50 ? <Text style={styles.fineText}>Próstata: homens negros ou com casos na família podem conversar com o médico já a partir dos 45 anos. Para os outros, a conversa começa aos 50.</Text> : null}
        <Text style={styles.fineText}>É um lembrete e não substitui o seu médico. Com sintomas, gravidez ou casos de câncer na família, os exames e os prazos podem ser outros.</Text>
      </View> : null}
    </ScrollView>
    <Sheet visible={Boolean(item)} title={title} onClose={close} busy={saving} footer={!item ? null : sheet.type === "form" ? <>
      <ErrorText>{formError}</ErrorText>
      <PrimaryButton title="Salvar" icon="check" loading={saving} onPress={save} />
      {form?.id ? <PrimaryButton title="Apagar registro" variant="soft" color={colors.danger} disabled={saving} onPress={remove} /> : null}
    </> : sheet.type === "how" ? <PrimaryButton title="Entendi" onPress={close} /> : <>
      <PrimaryButton title="Registrar exame" icon="plus" onPress={() => openForm(item)} />
      <PrimaryButton title="Como marcar" variant="soft" onPress={() => show("how", item)} />
    </>}>{info}{how}{formBody}</Sheet>
    <BottomTab navigation={navigation} active="History" />
  </SafeAreaView>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 14, paddingBottom: 124, gap: 12 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  topTitle: { flex: 1, textAlign: "center", fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  hero: { borderRadius: 28, padding: 20, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 16 },
  heroTitle: { fontFamily, fontSize: 25, lineHeight: 29, fontWeight: "600", letterSpacing: -0.5, color: "#FFFFFF" },
  heroText: { fontFamily, fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.82)", marginTop: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...softShadow },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  itemTitle: { fontFamily, fontSize: 16, lineHeight: 21, fontWeight: "600", color: colors.text },
  itemText: { fontFamily, fontSize: 13.5, lineHeight: 19, color: colors.textMuted },
  found: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.primary, marginTop: 12 },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  action: { flex: 1, minHeight: 46, borderRadius: 999, overflow: "hidden" },
  actionFill: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  actionText: { fontFamily, fontSize: 14.5, fontWeight: "600", color: "#FFFFFF" },
  list: { backgroundColor: colors.surface, borderRadius: 26, overflow: "hidden", ...softShadow },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, minHeight: 76 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  fact: { paddingVertical: 11, borderBottomWidth: 1, borderColor: colors.border, gap: 2 },
  factLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.textMuted },
  factValue: { fontFamily, fontSize: 15, lineHeight: 21, color: colors.text },
  link: { alignSelf: "flex-start", minHeight: 32, justifyContent: "center" },
  linkText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },
  dates: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  date: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 42, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.background },
  dateText: { fontFamily, fontSize: 13.5, fontWeight: "600", color: colors.text },
  body: { fontFamily, fontSize: 15, lineHeight: 22, color: colors.text },
  say: { backgroundColor: colors.primaryLight, borderRadius: 18, padding: 16, gap: 4 },
  sayText: { fontFamily, fontSize: 16, lineHeight: 23, color: colors.text },
  fine: { gap: 8, marginTop: 8, marginHorizontal: 4 },
  fineText: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.textMuted }
});
