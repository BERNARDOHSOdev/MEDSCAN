import Columns from "../components/Columns";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { Card, ErrorText, Field, Footnote, IconBubble, ListRow, Loading, PrimaryButton, Screen, SectionLabel, Sheet } from "../components/HealthUi";
import { dateTimeLabel, isoDay } from "../utils/healthDates";
import { saveBlob } from "../utils/examUpload";
import { downloadJson } from "../utils/downloadJson";

const ICONS = { analyses: "creation", vitals: "heart-pulse", care: "pill", doses: "check-circle-outline", labs: "flask-outline", examFiles: "file-image-outline", preventive: "clipboard-check-outline", symptoms: "notebook-heart-outline", cycle: "water-outline", shares: "link-variant", devices: "devices" };

export default function PrivacyScreen({ navigation }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { token, logout } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [exportingExams, setExportingExams] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token) { setLoading(false); return undefined; }
    setLoading(true); setError("");
    api.get("/privacy/summary").then(response => active && setData(response.data)).catch(() => active && setError("Não foi possível carregar o painel. Tente de novo.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token, revision]));

  async function exportAll() {
    setExporting(true); setNotice(""); setError("");
    try { const response = await api.get("/privacy/export"); await downloadJson(response.data, `medscan-meus-dados-${isoDay()}.json`); setNotice("Cópia dos seus dados gerada."); }
    catch (_) { setError("Não foi possível gerar a cópia. Tente de novo."); }
    finally { setExporting(false); }
  }
  async function exportExams() {
    setExportingExams(true); setNotice(""); setError("");
    try { const response = await api.get("/exam-files/export", { responseType: "blob", timeout: 600000 }); saveBlob(response.data, `medscan-exames-${isoDay()}.zip`); setNotice("Exames baixados em um arquivo .zip."); }
    catch (_) { setError("Não foi possível baixar os exames. Tente de novo."); }
    finally { setExportingExams(false); }
  }
  function ask(kind) { setSheetError(""); setPassword(""); setTyped(""); setConfirm(kind); }
  async function run() {
    setBusy(true); setSheetError("");
    try {
      if (confirm === "account") {
        await api.post("/privacy/delete-account", { password, confirmation: typed.trim().toUpperCase() });
        await logout();
        setConfirm(null);
        navigation.reset({ index: 0, routes: [{ name: "Welcome" }] });
        return;
      }
      const response = await api.delete(`/privacy/data/${confirm.id}`, { data: { confirm: true } });
      setConfirm(null); setNotice(`${response.data.deleted} ${response.data.deleted === 1 ? "registro apagado" : "registros apagados"} de ${confirm.label.toLowerCase()}.`); setRevision(value => value + 1);
    } catch (failure) { setSheetError(failure.response?.data?.message || "Não foi possível concluir. Tente de novo."); }
    finally { setBusy(false); }
  }

  if (!token) return <Screen navigation={navigation} title="Privacidade e dados" tab="Profile"><Card><Text style={styles.muted}>Entre na sua conta para ver e controlar seus dados.</Text></Card></Screen>;
  const total = data?.categories.reduce((sum, item) => sum + item.count, 0) || 0;
  const card = data?.emergencyCard;
  const examCount = data?.categories.find(item => item.id === "examFiles")?.count || 0;

  return <Screen navigation={navigation} title="Privacidade e dados" tab="Profile" onBack={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Profile")}>
    <View style={styles.hero}>
      <IconBubble icon="shield-lock-outline" color={colors.primary} size={52} />
      <Text style={styles.heroTitle}>Seus dados são seus</Text>
      <Text style={[styles.muted, { textAlign: "center" }]}>Veja o que está guardado, quem pode ver agora, baixe uma cópia ou apague o que quiser.</Text>
    </View>
    <ErrorText>{error}</ErrorText>
    {notice ? <Text accessibilityRole="alert" style={styles.success}>{notice}</Text> : null}
    {loading && !data ? <Loading /> : null}
    {data ? <Columns ratio={1.2} left={<>
      <SectionLabel>QUEM PODE VER AGORA</SectionLabel>
      <Card padded={false}>
        <ListRow first icon="stethoscope" title="Links com médicos" subtitle={data.activeShares ? `${data.activeShares} ${data.activeShares === 1 ? "link ativo" : "links ativos"}` : "Nenhum link ativo"} onPress={() => navigation.navigate("DoctorShare")} />
        <ListRow icon="card-account-details-star-outline" color={colors.danger} title="Cartão de emergência" subtitle={card?.enabled ? `Público pelo link ou QR · aberto ${card.accessCount} ${card.accessCount === 1 ? "vez" : "vezes"}${card.lastAccessAt ? `, último em ${dateTimeLabel(card.lastAccessAt)}` : ""}` : "Desativado"} onPress={() => navigation.navigate("EmergencyCard")} />
        <ListRow icon="robot-outline" title="Uso de IA" subtitle={data.aiConsent ? `Você autorizou em ${dateTimeLabel(data.aiConsent.acceptedAt)}. Os relatos vão para o provedor de IA.` : "Sem autorização. Nada é enviado para a IA."} onPress={() => navigation.navigate("Profile")} />
      </Card>

      <SectionLabel>O QUE ESTÁ GUARDADO · {total} {total === 1 ? "REGISTRO" : "REGISTROS"}</SectionLabel>
      <Card padded={false}>{data.categories.map((item, index) => <ListRow key={item.id} first={index === 0} icon={ICONS[item.id] || "database-outline"} title={item.label} subtitle={`${item.count} ${item.count === 1 ? "registro" : "registros"}`} right={item.deletable && item.count ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Apagar ${item.label}`} onPress={() => ask(item)} style={styles.deleteChip}><Text style={styles.deleteText}>Apagar</Text></TouchableOpacity> : <View />} />)}</Card>
      <Text style={styles.small}>Conta criada em {dateTimeLabel(data.account.createdAt)} · {data.relatives} {data.relatives === 1 ? "familiar" : "familiares"} no perfil.</Text>

      </>} right={<>
      <SectionLabel>SEUS DIREITOS</SectionLabel>
      <Card style={{ gap: 12 }}>
        <View style={styles.inline}><MaterialCommunityIcons name="download-outline" size={22} color={colors.primary} /><View style={{ flex: 1 }}><Text style={styles.rowTitle}>Baixar meus dados</Text><Text style={styles.muted}>Arquivo completo (JSON) com tudo o que está na sua conta.</Text></View></View>
        <PrimaryButton title="Baixar cópia" icon="download" variant="soft" loading={exporting} onPress={exportAll} />
        {examCount ? <PrimaryButton title={examCount === 1 ? "Baixar 1 exame (PDF ou foto)" : `Baixar ${examCount} exames (PDFs e fotos)`} icon="folder-zip-outline" variant="soft" loading={exportingExams} onPress={exportExams} /> : null}
      </Card>
      <Card style={{ gap: 12 }}>
        <View style={styles.inline}><MaterialCommunityIcons name="account-remove-outline" size={22} color={colors.danger} /><View style={{ flex: 1 }}><Text style={styles.rowTitle}>Excluir minha conta</Text><Text style={styles.muted}>Apaga a conta e todos os registros, anexos, links e o cartão de emergência. Não dá para desfazer.</Text></View></View>
        <PrimaryButton title="Excluir conta e dados" variant="soft" color={colors.danger} onPress={() => ask("account")} />
      </Card>
      <Footnote>Direitos previstos na LGPD (Lei 13.709/2018): acesso, portabilidade e eliminação dos dados.</Footnote>
    </>} /> : null}

    <Sheet visible={Boolean(confirm)} title={confirm === "account" ? "Excluir conta?" : `Apagar ${confirm?.label?.toLowerCase() || ""}?`} onClose={() => setConfirm(null)} busy={busy} footer={<>
      <ErrorText>{sheetError}</ErrorText>
      <PrimaryButton title={confirm === "account" ? "Excluir definitivamente" : "Apagar tudo desta categoria"} variant="primary" color={colors.danger} loading={busy} disabled={confirm === "account" && (!password || typed.trim().toUpperCase() !== "EXCLUIR")} onPress={run} />
      <PrimaryButton title="Cancelar" variant="soft" disabled={busy} onPress={() => setConfirm(null)} />
    </>}>
      {confirm === "account" ? <>
        <Text style={styles.body}>Todos os seus registros e os dos familiares cadastrados serão apagados. Links com médicos e o cartão de emergência deixam de funcionar na hora.</Text>
        <Text style={styles.body}>Se quiser guardar uma cópia, baixe seus dados antes.</Text>
        <Field label="Sua senha" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
        <Field label="Digite EXCLUIR para confirmar" value={typed} onChangeText={setTyped} autoCapitalize="characters" maxLength={10} />
      </> : confirm ? <Text style={styles.body}>{confirm.count} {confirm.count === 1 ? "registro será apagado" : "registros serão apagados"} da sua conta e de todos os familiares. Não dá para desfazer.</Text> : null}
    </Sheet>
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  hero: { alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12 },
  heroTitle: { fontFamily, fontSize: 22, fontWeight: "800", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  small: { fontFamily, fontSize: 12, color: colors.textMuted, paddingHorizontal: 4 },
  success: { fontFamily, fontSize: 14, color: colors.successText, textAlign: "center" },
  inline: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  body: { fontFamily, fontSize: 15, color: colors.text, lineHeight: 22 },
  deleteChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: `${colors.danger}14` },
  deleteText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.danger }
});
