// "Meus exames": every exam document of the person and the family as a gallery
// of thumbnails, with a full screen reader and a form to keep a new one.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import ExamGrid from "../components/ExamGrid";
import ExamScanner from "../components/ExamScanner";
import ExamTabs from "../components/ExamTabs";
import ExamViewer from "../components/ExamViewer";
import { forgetExamImages } from "../components/ExamImage";
import { HeaderAction } from "../components/Header";
import { PALETTE, SectionTitle } from "../components/IosKit";
import { Card, Chips, Empty, ErrorText, Field, Footnote, Loading, PrimaryButton, Screen, Sheet } from "../components/HealthUi";
import { EXAM_FILTERS, EXAM_TYPES, examsByYear, filterExams, formatLabel, nameFromFile, previousExam, sizeLabel } from "../utils/examFiles";
import { chooseFiles, preparePdf, preparePhotos } from "../utils/examUpload";
import { brDate, isoDay, parseBrDate } from "../utils/healthDates";
import { getMonitoredPeople } from "../utils/monitoredPeople";
import { getStoredItem, setStoredItem } from "../utils/storage";
import { useDesktop } from "../utils/responsive";

const HIDE_KEY = "medscan.examThumbsHidden";
const initials = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
const firstName = name => String(name || "").trim().split(/\s+/)[0];

export default function ExamFilesScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [relatives, setRelatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [person, setPerson] = useState(route.params?.personId && route.params.personId !== "self" ? route.params.personId : "all");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [form, setForm] = useState(null);
  // Photos being turned into a PDF: { files, open }.
  const [scan, setScan] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => { getStoredItem(HIDE_KEY).then(value => setHidden(value === "1")); return forgetExamImages; }, []);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    api.get("/profile").then(response => active && setRelatives(response.data.profile?.relatives || [])).catch(() => {});
    api.get("/exam-files").then(response => {
      if (!active) return;
      // Until the server has a place to keep files, "Exames" means results.
      if (!response.data.enabled) navigation.replace("LabResults", route.params);
      else setData(response.data);
    }).catch(failure => {
      if (!active) return;
      if (failure.response?.status === 404) navigation.replace("LabResults", route.params);
      else setError("Não foi possível carregar seus exames. Verifique a conexão e tente de novo.");
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [revision]));
  // The "+" button opens the choice straight away, once files are available.
  useEffect(() => {
    if (!route.params?.newRecord || !data) return;
    startAdding();
    navigation.setParams({ newRecord: undefined });
  }, [route.params?.newRecord, Boolean(data)]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const people = useMemo(() => getMonitoredPeople(user, relatives), [user, relatives]);
  const nameOf = file => file.monitoredPersonId === "self" ? firstName(user?.name) || "Você" : firstName(people.find(item => item.id === file.monitoredPersonId)?.name);
  const files = data?.files || [];
  const visible = useMemo(() => filterExams(files, { person, filter, query }), [data, person, filter, query]);
  const groups = useMemo(() => examsByYear(visible), [visible]);
  const ordered = useMemo(() => groups.flatMap(group => group.files), [groups]);
  const opened = files.find(file => file._id === openId) || null;

  function toggleHidden() { setHidden(!hidden); setStoredItem(HIDE_KEY, hidden ? "0" : "1"); }
  function startAdding() { setFormError(""); setNotice(""); setChoosing(true); }
  async function pick(kind) {
    setFormError("");
    try {
      const chosen = await chooseFiles(kind === "scan" ? "camera" : kind);
      if (!chosen.length) return;
      if (kind === "scan") { setScan({ files: chosen, open: true }); setChoosing(false); return; }
      setPreparing(true);
      startForm(kind === "pdf" ? await preparePdf(chosen[0]) : await preparePhotos(chosen));
      setChoosing(false);
    } catch (failure) { setFormError(failure.message || "Não foi possível abrir o arquivo."); }
    finally { setPreparing(false); }
  }
  function startForm(prepared) {
    const total = prepared.pages.reduce((sum, page) => sum + page.size, 0);
    setForm({ prepared: { ...prepared, total, preview: prepared.thumb ? URL.createObjectURL(prepared.thumb) : null }, name: nameFromFile(prepared.filename), type: "blood", person: person === "all" ? "self" : person, date: brDate(isoDay()), lab: "", consent: false });
  }
  function closeForm() { if (form?.prepared?.preview) URL.revokeObjectURL(form.prepared.preview); setForm(null); setFormError(""); }
  // Leaving the form of a scan goes back to its pages instead of losing them.
  function leaveForm() { if (form?.prepared?.scanned) setScan(current => current && { ...current, open: true }); closeForm(); }
  function edit(file) { setOpenId(null); setFormError(""); setForm({ id: file._id, name: file.name, type: file.type, person: file.monitoredPersonId, date: brDate(file.date), lab: file.lab || "", consent: true }); }

  async function save() {
    let date;
    if (!form.name.trim()) { setFormError("Informe o nome do exame."); return; }
    if (!form.type) { setFormError("Escolha o tipo do exame."); return; }
    try { date = parseBrDate(form.date); } catch (failure) { setFormError(failure.message); return; }
    if (date > isoDay()) { setFormError("A data do exame não pode estar no futuro."); return; }
    if (!form.id && !data.consent && !form.consent) { setFormError("Marque que você concorda para guardar o exame."); return; }
    setSaving(true); setProgress(0); setFormError("");
    const fields = { name: form.name.trim(), type: form.type, date, lab: form.lab.trim(), monitoredPersonId: form.person || "self", today: isoDay() };
    try {
      if (form.id) await api.patch(`/exam-files/${form.id}`, fields);
      else {
        const { prepared } = form, body = new FormData();
        for (const [key, value] of Object.entries({ ...fields, pageCount: String(prepared.pageCount), consent: form.consent ? "true" : "" })) body.append(key, value);
        prepared.pages.forEach((page, index) => body.append("files", page, prepared.format === "pdf" ? "exame.pdf" : `foto-${index + 1}.jpg`));
        if (prepared.thumb) body.append("thumb", prepared.thumb, "miniatura.jpg");
        await api.post("/exam-files", body, { timeout: 180000, onUploadProgress: event => setProgress(event.total ? event.loaded / event.total : 0) });
        setFilter("all"); setQuery(""); setPerson(current => current === "all" || current === fields.monitoredPersonId ? current : "all");
      }
      setNotice(form.id ? "Alterações salvas." : "Exame guardado.");
      closeForm(); setScan(null); setRevision(value => value + 1);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível guardar. Verifique a conexão e tente de novo."); }
    finally { setSaving(false); }
  }

  const step = direction => { const index = ordered.findIndex(file => file._id === openId); setOpenId(ordered[(index + direction + ordered.length) % ordered.length]._id); };
  const actions = {
    onShare: file => { setOpenId(null); navigation.navigate("DoctorShare", { personId: file.monitoredPersonId, examFile: { id: file._id, name: file.name }, revision: Date.now() }); },
    onEdit: edit,
    onDelete: async file => { await api.delete(`/exam-files/${file._id}`); setOpenId(null); setNotice("Exame apagado."); setRevision(value => value + 1); },
    onValues: file => { setOpenId(null); navigation.navigate("LabResults", { personId: file.monitoredPersonId, exam: undefined, demo: undefined, newRecord: Date.now(), fromFile: { id: file._id, name: file.name, date: file.date, lab: file.lab } }); }
  };

  const eye = <TouchableOpacity accessibilityRole="button" accessibilityLabel={hidden ? "Mostrar miniaturas" : "Esconder miniaturas"} accessibilityState={{ selected: hidden }} onPress={toggleHidden} style={styles.glass}><MaterialCommunityIcons name={hidden ? "eye-off-outline" : "eye-outline"} size={21} color="#FFFFFF" /></TouchableOpacity>;
  const subtitle = !data ? "" : !files.length ? "PDFs e fotos, tudo num lugar só" : `${files.length} ${files.length === 1 ? "arquivo" : "arquivos"}${relatives.length ? " da família" : ""}`;
  const chip = (item, selected, onPress) => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: pal.deepB, borderColor: pal.deepB }]}><Text style={[styles.chipText, selected && { color: "#FFFFFF" }]}>{item.label}</Text></TouchableOpacity>;

  const tabs = <ExamTabs active="files" onChange={() => navigation.replace("LabResults", { personId: person === "all" ? "self" : person })} />;
  const search = <View style={[styles.search, desktop && { flex: 1 }]}><MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} /><TextInput accessibilityLabel="Buscar exame" value={query} onChangeText={setQuery} placeholder="Buscar por exame ou laboratório" placeholderTextColor={colors.textMuted} style={styles.searchInput} />{query ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setQuery("")} style={styles.clear}><MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} /></TouchableOpacity> : null}</View>;
  const peopleRow = relatives.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={desktop ? { flexGrow: 0, flexShrink: 1 } : styles.bleed} contentContainerStyle={[styles.people, !desktop && { paddingHorizontal: 16 }]}>
    {[{ id: "all", name: "Todos" }, ...people].map(item => { const selected = person === item.id; return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setPerson(item.id)} style={[styles.person, desktop && styles.personDesktop]}>
      <View style={[styles.avatar, desktop && { width: 40, height: 40 }, { borderColor: selected ? colors.primary : "transparent" }]}>{item.id === "all" ? <MaterialCommunityIcons name="account-group" size={20} color={colors.primary} /> : <Text style={styles.avatarText}>{initials(item.name)}</Text>}</View>
      <Text numberOfLines={1} style={[styles.personName, selected && { color: colors.text, fontWeight: "700" }]}>{item.id === "all" ? "Todos" : firstName(item.name)}</Text>
    </TouchableOpacity>; })}
  </ScrollView> : null;
  const filters = <ScrollView horizontal showsHorizontalScrollIndicator={false} style={desktop ? { flexGrow: 0, flexShrink: 1, marginLeft: relatives.length ? "auto" : 0 } : styles.bleed} contentContainerStyle={[{ gap: 8 }, !desktop && { paddingHorizontal: 16 }]}>{EXAM_FILTERS.map(item => chip(item, filter === item.id, () => setFilter(item.id)))}</ScrollView>;

  const option = (kind, icon, title, text) => <TouchableOpacity key={kind} accessibilityRole="button" disabled={preparing} onPress={() => pick(kind)} style={[styles.option, preparing && { opacity: 0.5 }]}>
    <View style={styles.optionIcon}><MaterialCommunityIcons name={icon} size={23} color={colors.primary} /></View>
    <View style={{ flex: 1 }}><Text style={styles.optionTitle}>{title}</Text><Text style={styles.muted}>{text}</Text></View>
  </TouchableOpacity>;

  return <Screen navigation={navigation} title="Meus exames" subtitle={subtitle} right={data ? <>{files.length ? eye : null}<HeaderAction label="Adicionar exame" text={desktop ? "Adicionar exame" : "Adicionar"} onPress={startAdding} /></> : null}>
    {desktop ? <><View style={styles.line}>{tabs}{files.length ? search : null}</View>{files.length ? <View style={styles.line}>{peopleRow}{filters}</View> : null}</> : <>{tabs}{files.length ? <>{search}{peopleRow}{filters}</> : null}</>}
    {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
    {error ? <Card style={{ gap: 12 }}><ErrorText>{error}</ErrorText><PrimaryButton title="Tentar de novo" icon="refresh" variant="soft" onPress={() => setRevision(value => value + 1)} /></Card> : null}
    {loading && !data ? <Loading /> : null}
    {data && !files.length ? <Card><Empty icon="file-image-plus-outline" title="Guarde seus exames aqui" text="Escaneie o papel com a câmera ou escolha o PDF que o laboratório mandou. Na consulta, é só abrir." action={<PrimaryButton title="Adicionar primeiro exame" icon="plus" onPress={startAdding} />} /></Card> : null}
    {files.length && !visible.length ? <Card><Empty icon="file-search-outline" title="Nenhum exame encontrado" text="Tente outro nome ou limpe os filtros." action={<PrimaryButton title="Limpar filtros" variant="soft" onPress={() => { setPerson("all"); setFilter("all"); setQuery(""); }} />} /></Card> : null}
    {groups.map((group, index) => <View key={group.year} style={{ gap: 10 }}>
      <View style={styles.year}><SectionTitle title={group.year} colors={colors} first={index === 0} /><Text style={styles.muted}>{group.files.length} {group.files.length === 1 ? "arquivo" : "arquivos"}</Text></View>
      <ExamGrid files={group.files} hidden={hidden} nameOf={relatives.length ? nameOf : null} onOpen={file => setOpenId(file._id)} />
    </View>)}
    {files.length ? <Footnote>{sizeLabel(data.usedBytes)} usados de {Math.round(data.quotaBytes / 1048576)} MB. Guarde também os originais que o laboratório entregou.</Footnote> : null}

    <ExamViewer file={opened} previous={opened && previousExam(opened, files)} personName={opened ? nameOf(opened) : ""} onClose={() => setOpenId(null)} onStep={ordered.length > 1 && ordered.some(file => file._id === openId) ? step : null} actions={actions} />

    <Sheet visible={choosing} title="Adicionar exame" busy={preparing} onClose={() => setChoosing(false)}>
      <Text style={styles.muted}>Como está o seu exame?</Text>
      <View style={{ gap: 10 }}>
        {option("scan", "line-scan", "Escanear papel", "Recorta a folha, limpa a imagem e vira PDF, com uma ou mais páginas")}
        {option("pdf", "file-pdf-box", "Escolher PDF", "O arquivo que o laboratório mandou, até 10 MB")}
        {option("camera", "camera", "Tirar foto simples", "Raio-X e outras imagens, sem recorte")}
        {option("gallery", "image-multiple-outline", "Escolher da galeria", "Até 10 fotos do mesmo exame")}
      </View>
      {preparing ? <View style={styles.privacy}><Text style={styles.muted}>Preparando o arquivo…</Text></View> : null}
      <ErrorText>{formError}</ErrorText>
      <View style={styles.privacy}><MaterialCommunityIcons name="lock-outline" size={20} color={colors.primary} /><Text style={[styles.muted, { flex: 1 }]}>Só você vê seus arquivos. Eles não vão para a IA nem para o médico sem você mandar.</Text></View>
    </Sheet>

    {scan ? <ExamScanner visible={scan.open} files={scan.files} onClose={() => setScan(null)} onDone={prepared => { setFormError(""); setScan(current => ({ ...current, open: false })); startForm(prepared); }} /> : null}

    <Sheet visible={Boolean(form)} title={form?.id ? "Editar exame" : "Guardar exame"} busy={saving} onClose={leaveForm} footer={<><ErrorText>{formError}</ErrorText><PrimaryButton title={form?.id ? "Salvar" : "Guardar exame"} icon="check" loading={saving} onPress={save} />{saving && !form?.id ? <Text accessibilityLiveRegion="polite" style={[styles.muted, { textAlign: "center" }]}>{progress >= 1 ? "Guardando com segurança…" : `Enviando ${Math.round(progress * 100)}%`}</Text> : null}</>}>
      {form ? <>
        {form.prepared ? <View style={styles.preview}>
          <View style={styles.previewImage}>{form.prepared.preview ? <Image source={{ uri: form.prepared.preview }} accessibilityLabel="Prévia do exame" style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : <MaterialCommunityIcons name="file-pdf-box" size={36} color={colors.primary} />}</View>
          <View style={{ flex: 1, gap: 3 }}><Text style={styles.optionTitle}>{formatLabel({ ...form.prepared, files: form.prepared.pages.length })}</Text><Text style={styles.muted}>{sizeLabel(form.prepared.total)}{form.prepared.locked ? ". Este PDF tem senha: ele fica guardado, mas só abre depois de baixar." : ""}</Text></View>
        </View> : null}
        <Field label="Nome do exame" value={form.name} onChangeText={name => setForm({ ...form, name })} placeholder="Ex.: Hemograma completo" maxLength={120} />
        <View style={{ gap: 8 }}><Text style={styles.label}>Tipo</Text><Chips options={EXAM_TYPES} value={form.type} onChange={type => setForm({ ...form, type: type || form.type })} /></View>
        {relatives.length ? <View style={{ gap: 8 }}><Text style={styles.label}>De quem é</Text><Chips options={people.map(item => ({ id: item.id, label: item.id === "self" ? `${firstName(item.name)} (você)` : firstName(item.name) }))} value={form.person} onChange={id => setForm({ ...form, person: id || form.person })} /></View> : null}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Field style={{ flex: 1 }} label="Data do exame" value={form.date} onChangeText={date => setForm({ ...form, date })} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
          <Field style={{ flex: 1 }} label="Laboratório" value={form.lab} onChangeText={lab => setForm({ ...form, lab })} placeholder="Opcional" maxLength={120} />
        </View>
        {!form.id && !data?.consent ? <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: form.consent }} onPress={() => setForm({ ...form, consent: !form.consent })} style={styles.privacy}>
          <MaterialCommunityIcons name={form.consent ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={colors.primary} />
          <Text style={[styles.muted, { flex: 1, color: colors.text }]}>Concordo em guardar meus exames no MEDSCAN. Os arquivos ficam em um espaço privado na nuvem (Backblaze), fora do Brasil. Posso baixar ou apagar quando quiser.</Text>
        </TouchableOpacity> : null}
      </> : null}
    </Sheet>
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  glass: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  line: { flexDirection: "row", alignItems: "center", gap: 18 },
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 48, paddingLeft: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchInput: { flex: 1, minWidth: 0, height: 46, fontFamily, fontSize: 16, color: colors.text, outlineStyle: "none" },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  people: { gap: 14 },
  person: { alignItems: "center", gap: 6, width: 60 },
  personDesktop: { flexDirection: "row", width: "auto", gap: 8, paddingRight: 6 },
  avatar: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  avatarText: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.primary },
  personName: { fontFamily, fontSize: 13, fontWeight: "500", color: colors.textMuted },
  chip: { height: 42, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipText: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.textMuted },
  notice: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.successText, textAlign: "center" },
  year: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  muted: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  label: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  option: { flexDirection: "row", alignItems: "center", gap: 14, padding: 13, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  optionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  optionTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  privacy: { flexDirection: "row", gap: 10, alignItems: "center", padding: 13, borderRadius: 16, backgroundColor: colors.background },
  preview: { flexDirection: "row", alignItems: "center", gap: 14 },
  previewImage: { width: 88, height: 95, borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight }
});
