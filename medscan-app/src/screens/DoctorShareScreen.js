import Columns from "../components/Columns";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import QrCode from "../components/QrCode";
import { Card, Chips, Empty, ErrorText, Field, Footnote, IconBubble, Loading, Pill, PrimaryButton, Screen, SectionLabel, Segmented, Sheet } from "../components/HealthUi";
import { DEFAULT_SECTIONS, DURATIONS, SHARE_SECTIONS, deviceLabel, expiresLabel } from "../utils/shareSections";
import { shareUrl } from "../utils/publicLinks";
import { copyOrShare, shareText } from "../utils/copyText";
import { dateTimeLabel } from "../utils/healthDates";
import usePersonName from "../utils/usePersonName";

export default function DoctorShareScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const personId = route.params?.personId || "self";
  const personName = usePersonName(personId);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [form, setForm] = useState(null);
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [copied, setCopied] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    api.get("/shares").then(response => active && setLinks(response.data)).catch(() => active && setError("Não foi possível carregar seus links.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [revision]));

  // Coming from an exam: the link starts with only that file selected.
  const examFile = route.params?.examFile;
  useEffect(() => {
    if (!examFile) return;
    setFormError("");
    setForm({ hours: 24, sections: ["files"], label: "", examFile });
    navigation.setParams({ examFile: undefined, revision: undefined });
  }, [examFile?.id, route.params?.revision]);

  async function create() {
    if (!form.sections.length) { setFormError("Escolha pelo menos uma parte do prontuário."); return; }
    setBusy(true); setFormError("");
    try {
      const response = await api.post("/shares", { monitoredPersonId: personId, hours: form.hours, sections: form.sections, ...(form.examFile && form.sections.includes("files") ? { examFileIds: [form.examFile.id] } : {}), label: form.label.trim() });
      setForm(null); setCreated({ ...response.data, url: shareUrl(response.data.token) }); setCopied(""); setRevision(value => value + 1);
    } catch (failure) { setFormError(failure.response?.data?.message || "Não foi possível criar o link. Tente de novo."); }
    finally { setBusy(false); }
  }
  async function revoke(link) {
    setBusy(true);
    try { await api.post(`/shares/${link._id}/revoke`); setRevision(value => value + 1); }
    catch (_) { setError("Não foi possível encerrar o acesso. Tente de novo."); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { const result = await copyOrShare(created.url, "Prontuário MEDSCAN"); setCopied(result === "copied" ? "Link copiado." : ""); }
    catch (_) { setCopied("Selecione e copie o link acima."); }
  }

  const active = links.filter(link => link.active && link.monitoredPersonId === personId);
  const past = links.filter(link => !link.active && link.monitoredPersonId === personId);
  const linkCard = (link, index) => {
    const open = expanded === link._id;
    return <View key={link._id} style={[styles.link, index > 0 && styles.divider]}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded(open ? null : link._id)} style={styles.linkHead}>
        <IconBubble icon={link.active ? "link-variant" : "link-variant-off"} color={link.active ? colors.primary : colors.textMuted} size={40} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.rowTitle}>{link.label || "Link sem nome"}</Text>
          <Text style={styles.muted}>{link.revokedAt ? `Encerrado em ${dateTimeLabel(link.revokedAt)}` : expiresLabel(link.expiresAt)} · criado {dateTimeLabel(link.createdAt)}</Text>
          <Pill label={link.accesses.length ? `${link.accesses.length} ${link.accesses.length === 1 ? "acesso" : "acessos"}` : "Ninguém abriu ainda"} color={link.accesses.length ? colors.info : colors.textMuted} icon="eye-outline" />
        </View>
        <MaterialCommunityIcons name={open ? "chevron-up" : "chevron-down"} size={22} color={colors.textMuted} />
      </TouchableOpacity>
      {open ? <View style={styles.linkBody}>
        <Text style={styles.label}>O que está visível</Text>
        <Text style={styles.muted}>{link.sections.map(id => id === "files" && link.files ? `${link.files} ${link.files === 1 ? "arquivo de exame" : "arquivos de exames"}` : SHARE_SECTIONS.find(item => item.id === id)?.label).filter(Boolean).join(", ")}</Text>
        <Text style={styles.label}>Quem acessou</Text>
        {link.accesses.length ? link.accesses.map((access, i) => <View key={i} style={styles.access}>
          <MaterialCommunityIcons name="account-circle-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1 }}><Text style={styles.accessName}>{access.viewerName}{access.viewerRegistry ? ` · ${access.viewerRegistry}` : ""}</Text><Text style={styles.muted}>{dateTimeLabel(access.at)} · {deviceLabel(access.device)}</Text></View>
        </View>) : <Text style={styles.muted}>Ninguém abriu este link.</Text>}
        {link.active ? <PrimaryButton title="Encerrar acesso agora" icon="link-variant-off" variant="soft" color={colors.danger} disabled={busy} onPress={() => revoke(link)} /> : null}
      </View> : null}
    </View>;
  };

  return <Screen navigation={navigation} title="Compartilhar com médico" subtitle={personName} fab={{ label: "Criar link para médico", text: "Novo link", icon: "link-plus", onPress: () => { setFormError(""); setForm({ hours: 24, sections: DEFAULT_SECTIONS, label: "" }); } }}>
    <Columns left={<>
    <View style={styles.intro}>
      <IconBubble icon="stethoscope" color={colors.primary} size={48} />
      <View style={{ flex: 1, gap: 4 }}><Text style={styles.introTitle}>Você decide o que, para quem e por quanto tempo</Text><Text style={styles.muted}>O link para de funcionar sozinho no prazo escolhido. Quem abrir precisa se identificar, e você vê aqui o nome e o horário.</Text></View>
    </View>
    <ErrorText>{error}</ErrorText>
    {loading && !links.length ? <Loading /> : null}
    {!loading && !active.length && !past.length && !error ? <Card><Empty icon="link-variant" title="Nenhum link ainda" text="Crie um link na hora da consulta e mostre o QR code ao médico, ou envie por mensagem." action={<PrimaryButton title="Criar link" icon="link-plus" onPress={() => setForm({ hours: 24, sections: DEFAULT_SECTIONS, label: "" })} />} /></Card> : null}
    {active.length ? <SectionLabel>ATIVOS</SectionLabel> : null}
    {active.length ? <Card padded={false}>{active.map(linkCard)}</Card> : null}
    </>} right={past.length ? <>
    {past.length ? <SectionLabel>ENCERRADOS E EXPIRADOS</SectionLabel> : null}
    {past.length ? <Card padded={false}>{past.slice(0, 15).map(linkCard)}</Card> : null}
    </> : null} />
    <Footnote>O médico vê só a leitura do que você escolheu, sem poder alterar nada. Relatos para a IA não são compartilhados.</Footnote>

    <Sheet visible={Boolean(form)} title="Novo link para médico" onClose={() => setForm(null)} busy={busy} footer={<><ErrorText>{formError}</ErrorText><PrimaryButton title="Criar link" icon="link-plus" loading={busy} onPress={create} /></>}>
      {form ? <>
        <Field label="Para quem? (só você vê)" value={form.label} onChangeText={label => setForm({ ...form, label })} placeholder="Ex.: Dra. Paula, cardiologista" maxLength={80} />
        <View style={{ gap: 8 }}><Text style={styles.label}>Vale por</Text><Segmented options={DURATIONS} value={form.hours} onChange={hours => setForm({ ...form, hours })} /></View>
        <View style={{ gap: 8 }}><Text style={styles.label}>O que o médico pode ver</Text><Chips multiple options={SHARE_SECTIONS} value={form.sections} onChange={sections => setForm({ ...form, sections })} /><Text style={styles.hint}>{form.examFile && form.sections.includes("files") ? `De arquivos, o médico verá só “${form.examFile.name}”.` : form.sections.includes("files") ? "O médico verá todos os PDFs e fotos de exames desta pessoa." : "O ciclo menstrual e os arquivos de exames ficam de fora, a menos que você marque."}</Text></View>
      </> : null}
    </Sheet>

    <Sheet visible={Boolean(created)} title="Link pronto" onClose={() => setCreated(null)} footer={created ? <>
      <PrimaryButton title={copied === "Link copiado." ? "Copiado" : "Copiar link"} icon={copied === "Link copiado." ? "check" : "content-copy"} onPress={copy} />
      <PrimaryButton title="Enviar por mensagem" icon="share-variant" variant="soft" onPress={() => shareText(`Meu prontuário no MEDSCAN (acesso temporário): ${created.url}`, "Prontuário MEDSCAN").catch(() => {})} />
    </> : null}>
      {created ? <>
        <View style={styles.qr}><QrCode value={created.url} size={220} /><Text style={styles.muted}>Mostre ao médico para ele abrir na câmera do celular.</Text></View>
        <Text selectable style={styles.url}>{created.url}</Text>
        {copied ? <Text style={[styles.muted, { color: colors.successText }]}>{copied}</Text> : null}
        <View style={styles.warning}><MaterialCommunityIcons name="lock-outline" size={18} color={colors.alertText} /><Text style={[styles.muted, { flex: 1, color: colors.alertText }]}>Por segurança, o endereço completo só aparece agora. Se perder, crie outro link e encerre este. {expiresLabel(created.expiresAt).replace(/^e/, "E")}.</Text></View>
      </> : null}
    </Sheet>
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  intro: { flexDirection: "row", gap: 14, padding: 16, borderRadius: 20, backgroundColor: colors.primaryLight },
  introTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted },
  label: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.text },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  link: { padding: 14, gap: 12 },
  linkHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  linkBody: { gap: 8, paddingLeft: 52 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  access: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6 },
  accessName: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  qr: { alignItems: "center", gap: 10, padding: 16, borderRadius: 20, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border },
  url: { fontFamily, fontSize: 13, color: colors.primary, backgroundColor: colors.background, padding: 12, borderRadius: 12 },
  warning: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.alertSurface, borderWidth: 1, borderColor: colors.alertBorder }
});
