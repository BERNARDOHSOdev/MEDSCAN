import ThemePreference from "../components/ThemePreference";
import { useAppTheme } from "../context/ThemeContext";
import { useDesktop, desktopPage } from "../utils/responsive";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, Text, View, TouchableOpacity, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import BottomTab from "../components/BottomTab";
import { CircleButton, GlowBackground, PALETTE, PageHeader, RoundIcon, SectionTitle, heroShadow, softShadow, switchColors } from "../components/IosKit";
import { LinearGradient } from "expo-linear-gradient";
import { AiConsentPanel } from "../components/AiConsentModal";
import PushRemindersPanel from "../components/PushRemindersPanel";
import Button from "../components/Button";
import Input from "../components/Input";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";

const screens = { privacyCenter: "Privacy", emergencyCard: "EmergencyCard" };
const titles = { edit: "Seus dados", privacy: "Prévias no prontuário", notifications: "Notificações", preferences: "Preferências", help: "Como podemos ajudar?", logout: "Sair da conta?" };
const faqs = [
  ["Onde encontro uma análise anterior?", "Abra Prontuário e toque em Sintomas e orientações ou Exames e imagens. Selecione um registro para ver a orientação completa."],
  ["Como acompanho um familiar?", "Em Perfil › Minha família, toque em Adicionar. Só o nome é obrigatório; idade, sangue, condições, alergias e remédios ajudam o médico e a IA. Depois escolha a pessoa no prontuário ou no monitoramento, ou toque no nome dela para abrir a ficha."],
  ["Por que uma medição aparece vazia?", "Um traço indica que não há uma medição disponível. No prontuário, use Registrar medição quando o serviço estiver disponível."],
  ["Não consigo acessar meus dados", "Confira sua conexão e tente carregar a página novamente. Se a sessão expirou, entre na conta de novo. Seus registros salvos ficam associados à sua conta."]
];
function SettingSwitch({ title, description, value, onValueChange }) {
  const { colors, styles: s } = useAppTheme(createStyles);
  return <View style={s.switchRow}><View style={s.copy}><Text style={s.rowTitle}>{title}</Text><Text style={s.muted}>{description}</Text></View><Switch accessibilityLabel={title} value={value} onValueChange={onValueChange} {...switchColors(colors)} /></View>;
}
export default function ProfileScreen({ navigation, route }) {
  const { colors, styles: s, isDark, setMode, simple, setSimple } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
  const { width } = useWindowDimensions();
  const wide = desktop && width >= 1360;
  const [shares, setShares] = useState(null);
  const [themeBusy, setThemeBusy] = useState(false);
  const { user, token, logout, logoutEverywhere, refreshMe } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [modal, setModal] = useState("");
  const [draft, setDraft] = useState({});
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [faq, setFaq] = useState(-1);
  useFocusEffect(useCallback(() => {
    let active = true;
    setData(null); setError("");
    if (!token) return;
    setLoading(true);
    api.get("/shares").then(response => { if (active) setShares((Array.isArray(response.data) ? response.data : []).filter(link => link.active).length); }).catch(() => {});
    api.get("/profile").then(response => { if (active) setData(response.data); }).catch(() => { if (active) setError("Não foi possível carregar seu perfil."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, revision]));
  useEffect(() => {
    if (route.params?.openFamilyForm) { navigation.setParams({ openFamilyForm: false }); navigation.navigate("RelativeForm"); }
  }, [route.params?.openFamilyForm]);
  useEffect(() => {
    if (route.params?.notice) { setNotice(route.params.notice); navigation.setParams({ notice: undefined }); }
  }, [route.params?.notice]);
  const person = data?.user || user || {};
  const relatives = data?.profile?.relatives || [];
  function open(key) {
    setSaveError(""); setNotice(""); setDraft(data?.profile?.settings || {});
    setName(key === "edit" ? person.name || "" : ""); setAge(key === "edit" && person.age != null ? String(person.age) : ""); setModal(key);
  }
  function preference(key, value) { setDraft(current => ({ ...current, appPreferences: { ...current.appPreferences, [key]: value } })); }
  async function save() {
    if (saving) return;
    let payload;
    if (modal === "edit") {
      if (!name.trim()) { setSaveError("Informe o nome."); return; }
      if (age.trim() && (!Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 120)) { setSaveError("Informe uma idade entre 0 e 120 anos."); return; }
      payload = { name: name.trim(), age: age.trim() ? Number(age) : null };
    } else payload = { settings: draft };
    setSaving(true); setSaveError("");
    try {
      if (["privacy", "notifications", "preferences"].includes(modal)) {
        const current = await api.get("/profile");
        const settings = current.data.profile?.settings || {};
        const appPreferences = { ...settings.appPreferences };
        if (modal === "privacy") appPreferences.hideHealthPreviews = draft.appPreferences?.hideHealthPreviews === true;
        if (modal === "preferences") {
          appPreferences.compactHistory = draft.appPreferences?.compactHistory === true;
          appPreferences.oldestFirst = draft.appPreferences?.oldestFirst === true;
        }
        payload = { settings: { ...settings, appPreferences, ...(modal === "notifications" ? { notifications: draft.notifications !== false } : {}) } };
      }
      const response = await api.put("/profile", payload);
      setData(response.data);
      if (modal === "edit") await refreshMe().catch(() => {});
      setModal(""); setNotice("Alterações salvas na sua conta.");
      return true;
    } catch (_) { setSaveError("Não foi possível salvar. Suas alterações continuam aqui para tentar novamente."); }
    finally { setSaving(false); }
  }
  const initials = (person.name || "Você").trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const editable = ["edit", "privacy", "notifications", "preferences"].includes(modal);
  const go = key => screens[key] ? navigation.navigate(token ? screens[key] : "Login", token ? undefined : { returnToPrevious: true }) : ["help", "preferences"].includes(key) || token ? open(key) : navigation.navigate("Login", { returnToPrevious: true });
  const waiting = key => !["help", "preferences"].includes(key) && !screens[key] && Boolean(token) && !data;
  async function changeTheme(mode) {
    if (themeBusy || (mode === "dark") === isDark) return;
    setThemeBusy(true); setNotice("");
    try { await setMode(mode); } catch { setNotice("Não foi possível salvar o tema neste aparelho."); } finally { setThemeBusy(false); }
  }
  async function changeSimple(value) {
    setNotice("");
    try { await setSimple(value); } catch { setNotice("Não foi possível salvar o visual neste aparelho."); }
  }
  const row = ([key, icon, title, description, color], index) => <TouchableOpacity accessibilityRole="button" key={key} disabled={waiting(key)} style={s.row} onPress={() => go(key)}>
    {index > 0 ? <View style={s.divider} /> : null}
    <RoundIcon name={icon} color={color} size={42} iconSize={20} />
    <View style={s.copy}><Text style={s.rowTitle}>{title}</Text><Text style={s.muted} numberOfLines={2}>{description}</Text></View>
    <Icon name="chevron-right" size={18} color={colors.textMuted} />
  </TouchableOpacity>;
  const tint = { green: colors.primary, gray: colors.textMuted, purple: colors.purple, amber: colors.alertText, blue: colors.info, teal: isDark ? "#72CAA9" : "#2E987E", red: colors.danger, rose: isDark ? "#EBA0B8" : "#C0607A" };
  const account = [
    ["privacyCenter", "shield-account-outline", "Privacidade e meus dados", "Quem vê, baixar cópia, apagar dados", tint.green],
    ["privacy", "eye-off-outline", "Prévias no prontuário", "Ocultar títulos nas listas", tint.gray],
    ["ai", "creation", "Uso de IA e dados", "Quem recebe seus relatos e o consentimento", tint.purple],
    ["notifications", "bell-outline", "Notificações", "Lembretes de remédio e consulta", tint.amber]
  ];
  const stats = [[relatives.length, relatives.length === 1 ? "familiar" : "familiares"], [shares ?? "—", shares === 1 ? "link ativo" : "links ativos"], [person.age != null ? person.age : "—", "anos"]];

  const identity = <View style={[s.identity, heroShadow]}>
    <GlowBackground from={pal.deepB} to={pal.deepA} glow={pal.deepC} cx="50%" cy="0%" r="110%" stop={0.6} />
    <View pointerEvents="none" style={s.rings} />
    <LinearGradient colors={["#8FF0D2", "#1EA584"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.bigAvatar}><View style={s.bigAvatarInner}><Text style={s.bigInitials}>{token ? initials : <Icon name="account-outline" size={34} color="#BDF3E2" />}</Text></View></LinearGradient>
    <Text style={s.name} numberOfLines={2}>{person.name || "Seu espaço de cuidado"}</Text>
    <Text style={s.email} numberOfLines={1}>{token ? [person.email, person.age != null ? `${person.age} anos` : null].filter(Boolean).join(" · ") : "Entre para organizar seus dados de saúde"}</Text>
    {token ? <View style={s.stats}>{stats.map(([value, label], index) => <View key={label} style={[s.stat, index > 0 && s.statLine]}><Text style={s.statValue}>{data ? value : "—"}</Text><Text style={s.statLabel}>{label}</Text></View>)}</View> : null}
    <TouchableOpacity accessibilityRole="button" disabled={Boolean(token) && !data} style={s.pillWhite} onPress={() => token ? open("edit") : navigation.navigate("Login", { returnToPrevious: true })}><Icon name={token ? "pencil-outline" : "login"} size={17} color="#0A2722" /><Text style={s.pillWhiteText}>{token ? "Editar perfil" : "Entrar na conta"}</Text></TouchableOpacity>
  </View>;

  const care = <>
    <SectionTitle title="Seu cuidado" colors={colors} />
    <View style={s.pair}>
      {[["heart-pulse", tint.rose, "Monitoramento", "Acompanhar medições", "Abrir", () => navigation.navigate("Monitoring"), false],
        ["account-group-outline", tint.teal, "Minha família", data ? `${relatives.length} ${relatives.length === 1 ? "pessoa cadastrada" : "pessoas cadastradas"}` : "Pessoas que você cuida", "Adicionar", () => token ? navigation.navigate("RelativeForm") : navigation.navigate("Login", { returnToPrevious: true }), false]
      ].map(([icon, color, title, text, action, onPress, disabled]) => <TouchableOpacity key={title} accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.card, s.shortcut]}>
        <RoundIcon name={icon} color={color} size={44} iconSize={21} />
        <Text style={s.rowTitle}>{title}</Text><Text style={s.muted}>{text}</Text>
        <View style={s.shortcutGo}><Text style={s.link}>{action}</Text><View style={[s.goDark, { backgroundColor: pal.deepA }]}><Icon name="arrow-right" size={16} color="#FFFFFF" /></View></View>
      </TouchableOpacity>)}
    </View>
    {relatives.length ? <View style={s.familyList}>{relatives.map(relative => <TouchableOpacity key={relative.id} accessibilityRole="button" accessibilityLabel={`Abrir ficha de ${relative.name}`} onPress={() => navigation.navigate("Relative", { id: relative.id })} style={s.familyChip}><Icon name="account-heart-outline" size={15} color={colors.primary} /><Text style={s.familyName}>{relative.name}</Text>{relative.relation ? <Text style={s.familyRelation}>{relative.relation}</Text> : null}<Icon name="chevron-right" size={15} color={colors.textMuted} /></TouchableOpacity>)}</View> : null}
    <TouchableOpacity accessibilityRole="button" onPress={() => go("emergencyCard")} style={[s.card, s.emergency]}>
      <LinearGradient colors={[colors.surface, isDark ? "#2A1C1F" : "#FBEDEE"]} start={{ x: 0.3, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <RoundIcon name="card-account-details-star-outline" color={tint.red} size={50} iconSize={23} />
      <View style={s.copy}><Text style={s.rowTitle}>Cartão de emergência</Text><Text style={s.muted}>Abre sem login, para quem for te socorrer</Text></View>
      <View style={s.circ}><Icon name="qrcode" size={18} color={colors.text} /></View>
    </TouchableOpacity>
  </>;

  const settings = <>
    <SectionTitle title="Ajustes da conta" colors={colors} first={wide} />
    <View style={s.list}>{account.map(row)}</View>
    <SectionTitle title="Aparência e ajuda" colors={colors} />
    <View style={s.list}>
      <View style={s.row}>
        <RoundIcon name="theme-light-dark" color={tint.blue} size={42} iconSize={20} />
        <View style={s.copy}><Text style={s.rowTitle}>Tema</Text><Text style={s.muted}>Salvo neste aparelho</Text></View>
        <View style={s.segment} accessibilityRole="radiogroup">{[["light", "Claro"], ["dark", "Escuro"]].map(([mode, label]) => { const on = (mode === "dark") === isDark; return <TouchableOpacity key={mode} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: themeBusy }} disabled={themeBusy} onPress={() => changeTheme(mode)} style={[s.segmentItem, on && s.segmentOn]}><Text style={[s.segmentText, on && s.segmentTextOn]}>{label}</Text></TouchableOpacity>; })}</View>
      </View>
      <View style={s.row}>
        <View style={s.divider} />
        <RoundIcon name="format-size" color={tint.green} size={42} iconSize={20} />
        <View style={s.copy}><Text style={s.rowTitle}>Visual simples</Text><Text style={s.muted}>Letras maiores e menos coisas na tela. Salvo neste aparelho</Text></View>
        <Switch accessibilityLabel="Visual simples" value={simple} onValueChange={changeSimple} {...switchColors(colors)} />
      </View>
      {[["preferences", "tune-variant", "Preferências", "Seu prontuário, do seu jeito", tint.teal], ["help", "help-circle-outline", "Ajuda", "Respostas para o dia a dia", tint.gray]].map((item, index) => row(item, index + 1))}
    </View>
    {token ? <TouchableOpacity accessibilityRole="button" style={[s.card, s.logout]} onPress={() => open("logout")}><Icon name="logout" size={19} color={colors.danger} /><Text style={s.logoutText}>Sair da conta</Text></TouchableOpacity> : null}
  </>;

  return <SafeAreaView style={[s.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView contentContainerStyle={[s.content, desktop && s.contentDesktop, wide && s.contentWide]} showsVerticalScrollIndicator={false}>
      <PageHeader eyebrow={token ? "Sua conta" : "Boas-vindas"} title="Perfil" colors={colors} desktop={desktop} right={<CircleButton icon="bell-outline" label="Notificações" onPress={() => navigation.navigate("Notifications")} colors={colors} />} />
      {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <View style={[s.card, { gap: 12 }]}><Text style={s.error}>Não foi possível carregar seu perfil.</Text><Button title="Tentar novamente" variant="soft" onPress={() => setRevision(value => value + 1)} /></View> : null}
      {notice ? <Text accessibilityRole="alert" style={s.success}>{notice}</Text> : null}
      {wide ? <View style={s.columns}>
        <View style={[s.column, { flex: 3 }]}>{identity}{care}</View>
        <View style={[s.column, { flex: 2 }]}>{settings}</View>
      </View> : <>{identity}{care}{settings}</>}
    </ScrollView>
    <BottomTab navigation={navigation} active="Profile" />
    <Modal visible={Boolean(modal)} transparent animationType="slide" onRequestClose={() => !saving && setModal("")}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.backdrop}><SafeAreaView style={s.sheet}>
        <View style={s.sheetHeader}><Text style={s.sheetTitle}>{titles[modal]}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" disabled={saving} onPress={() => setModal("")}><Icon name="close" size={24} color={colors.primary} /></TouchableOpacity></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetBody}>
          {modal === "edit" ? <><Text style={s.muted}>{person.email}</Text><Input label="Nome" value={name} onChangeText={setName} placeholder="Nome completo" /><Input label="Idade (opcional)" value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="Idade em anos" /></> : null}
          {modal === "ai" ? <AiConsentPanel /> : null}
          {modal === "privacy" ? <><SettingSwitch title="Ocultar prévias de saúde" description="Esconde os títulos das análises nas listas do prontuário e da central. Os detalhes continuam acessíveis ao abrir um registro." value={draft.appPreferences?.hideHealthPreviews === true} onValueChange={value => preference("hideHealthPreviews", value)} /><View style={s.tip}><Icon name="information-outline" size={22} color={colors.primary} /><Text style={[s.muted, s.copy]}>Esta opção altera a exibição das listas. Ao terminar de usar um aparelho compartilhado, saia da sua conta.</Text></View></> : null}
          {modal === "notifications" ? <><PushRemindersPanel /><View style={s.sheetDivider} /><SettingSwitch title="Atualizações na central" description="Mostra suas análises recentes na página Notificações. Esta opção não muda os lembretes no celular acima." value={draft.notifications !== false} onValueChange={value => setDraft(current => ({ ...current, notifications: value }))} /><Button title="Salvar e abrir central" variant="soft" loading={saving} onPress={async () => { if (await save()) navigation.navigate("Notifications"); }} /></> : null}
          {modal === "preferences" ? <><ThemePreference />{token && data ? <><SettingSwitch title="Lista compacta" description="Reduz o espaço dos cartões de análises no prontuário." value={draft.appPreferences?.compactHistory === true} onValueChange={value => preference("compactHistory", value)} /><SettingSwitch title="Mais antigos primeiro" description="Altera a ordem das análises no prontuário. Desativado: mais recentes primeiro." value={draft.appPreferences?.oldestFirst === true} onValueChange={value => preference("oldestFirst", value)} /></> : null}</> : null}
          {modal === "help" ? faqs.map(([question, answer], index) => <View key={question} style={s.faq}><TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: faq === index }} style={s.faqHeading} onPress={() => setFaq(faq === index ? -1 : index)}><Text style={[s.rowTitle, s.copy]}>{question}</Text><Icon name={faq === index ? "minus" : "plus"} size={20} color={colors.primary} /></TouchableOpacity>{faq === index ? <Text style={s.muted}>{answer}</Text> : null}</View>) : null}
          {modal === "logout" ? <><Text style={s.muted}>Você precisará entrar novamente para acessar seus registros.</Text><Button title="Sair da conta" loading={saving} onPress={async () => { setSaving(true); try { const result = await logout(); setModal(""); navigation.reset({ index: 0, routes: [{ name: "Login", params: { logoutWarning: !result.remoteConfirmed ? (result.localRemembered ? "O acesso neste aplicativo foi bloqueado, mas não foi possível encerrar a sessão no servidor. Para encerrar o cookie, limpe os dados deste site no navegador." : "O acesso foi bloqueado nesta tela, mas a saída não pôde ser salva nem confirmada no servidor. Limpe os dados deste site no navegador antes de fechar ou recarregar.") : undefined } }] }); } catch (_) { setSaveError("Não foi possível encerrar a sessão. Tente novamente."); } finally { setSaving(false); } }} />{token && token !== "cookie" ? <Button title="Sair em todos os aparelhos" variant="soft" disabled={saving} onPress={async () => { setSaving(true); setSaveError(""); try { await logoutEverywhere(); setModal(""); navigation.reset({ index: 0, routes: [{ name: "Login" }] }); } catch (_) { setSaveError("Não foi possível sair em todos os aparelhos. Verifique a internet e tente novamente."); } finally { setSaving(false); } }} /> : null}<Button title="Continuar no app" variant="soft" disabled={saving} onPress={() => setModal("")} /></> : null}
          {saveError ? <Text accessibilityRole="alert" style={s.error}>{saveError}</Text> : null}
          {editable && (modal !== "preferences" || (token && data)) ? <Button title="Salvar alterações" loading={saving} onPress={save} /> : null}
        </ScrollView>
      </SafeAreaView></KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}
const createStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124, gap: 12 },
  contentDesktop: { maxWidth: 780, paddingTop: 34, paddingHorizontal: 32, paddingBottom: 48 },
  contentWide: { maxWidth: 1160 },
  columns: { flexDirection: "row", gap: 22, alignItems: "flex-start" },
  column: { gap: 12, minWidth: 0 },
  identity: { borderRadius: 28, paddingVertical: 24, paddingHorizontal: 20, alignItems: "center", overflow: "hidden" },
  rings: { position: "absolute", right: -60, bottom: -120, width: 260, height: 260, borderRadius: 130, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  bigAvatar: { width: 88, height: 88, borderRadius: 44, padding: 3 },
  bigAvatarInner: { flex: 1, borderRadius: 41, backgroundColor: "#0D332C", alignItems: "center", justifyContent: "center" },
  bigInitials: { fontFamily, fontSize: 28, fontWeight: "600", letterSpacing: 0.5, color: "#BDF3E2" },
  name: { fontFamily, fontSize: 24, fontWeight: "600", letterSpacing: -0.5, color: "#FFFFFF", marginTop: 12, textAlign: "center" },
  email: { fontFamily, fontSize: 13.5, color: "rgba(255,255,255,0.7)", marginTop: 2, textAlign: "center" },
  stats: { flexDirection: "row", alignSelf: "stretch", marginTop: 18, backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 18, paddingVertical: 12 },
  stat: { flex: 1, alignItems: "center" },
  statLine: { borderLeftWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  statValue: { fontFamily, fontSize: 19, fontWeight: "600", color: "#FFFFFF" },
  statLabel: { fontFamily, fontSize: 11.5, color: "rgba(255,255,255,0.66)", marginTop: 1 },
  pillWhite: { flexDirection: "row", alignItems: "center", gap: 7, height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#FFFFFF", marginTop: 16 },
  pillWhiteText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#0A2722" },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 16, ...softShadow },
  pair: { flexDirection: "row", gap: 12, alignItems: "stretch" },
  shortcut: { flex: 1, minWidth: 0, gap: 8, minHeight: 156 },
  shortcutGo: { marginTop: "auto", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  goDark: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  emergency: { flexDirection: "row", alignItems: "center", gap: 14, overflow: "hidden" },
  circ: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text },
  muted: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  link: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.primary },
  familyList: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: 2 },
  familyChip: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 999, ...softShadow },
  familyName: { fontFamily, fontSize: 12.5, fontWeight: "600", color: colors.text },
  familyRelation: { fontFamily, fontSize: 12, color: colors.textMuted },
  list: { backgroundColor: colors.surface, borderRadius: 22, overflow: "hidden", ...softShadow },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14, gap: 12, minHeight: 66 },
  divider: { position: "absolute", top: 0, left: 70, right: 0, height: 1, backgroundColor: colors.border },
  segment: { flexDirection: "row", backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 2 },
  segmentItem: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 8 },
  segmentOn: { backgroundColor: colors.surface, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 4, elevation: 1 },
  segmentText: { fontFamily, fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  segmentTextOn: { color: colors.text },
  logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, paddingVertical: 0, borderRadius: 18, marginTop: 4 },
  logoutText: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.danger },
  error: { fontFamily, color: colors.danger, fontSize: 13, lineHeight: 20 }, success: { fontFamily, color: colors.primary, fontSize: 13 },
  backdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: "rgba(10,35,30,0.45)" }, sheet: { width: "100%", maxWidth: 640, maxHeight: "90%", backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 }, sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 22, gap: 12 }, sheetTitle: { flex: 1, fontFamily, fontSize: 21, fontWeight: "700", color: colors.text }, sheetBody: { padding: 22, paddingTop: 0, paddingBottom: 32, gap: 20 }, switchRow: { flexDirection: "row", alignItems: "center", gap: 15, paddingVertical: 12 }, sheetDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, tip: { backgroundColor: colors.background, padding: 16, borderRadius: 16, flexDirection: "row", gap: 10 }, faq: { backgroundColor: colors.background, padding: 16, borderRadius: 16, gap: 12 }, faqHeading: { flexDirection: "row", alignItems: "center", gap: 10 }
});
