import Columns from "../components/Columns";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import { CircleButton, GlowBackground, PALETTE, RoundIcon, heroShadow, softShadow } from "../components/IosKit";
import { useAppTheme } from "../context/ThemeContext";
import api from "../api/client";
import { desktopPage, desktopWide, useDesktop } from "../utils/responsive";
import BottomTab from "../components/BottomTab";
import { fontFamily } from "../constants/theme";
import { ageFromBirthDate, sexLabel } from "../utils/relativeForm";
import { careRoutes } from "../utils/careRecords";
import { emergencyUrl } from "../utils/publicLinks";
import { copyOrShare } from "../utils/copyText";

const firstName = name => String(name || "").trim().split(/\s+/)[0] || "";
const initialsOf = name => String(name || "").trim().split(/\s+/).slice(0, 2).map(word => word[0] || "").join("").toUpperCase() || "?";

// The relative's page: who they are, what matters in an emergency, and the
// way into their prontuário. Editing and removing start here.
export default function RelativeScreen({ navigation, route }) {
  const { colors, styles: s, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
  const id = route.params?.id;
  const [state, setState] = useState({ status: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState(route.params?.notice || "");
  const [error, setError] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    const person = encodeURIComponent(id || "");
    Promise.all([
      api.get("/profile"),
      api.get(`/care?personId=${person}`).catch(() => ({ data: { records: [] } })),
      api.get(`/monitoring/history?personId=${person}`).catch(() => ({ data: { records: [] } }))
    ]).then(([profile, care, vitals]) => {
      if (!active) return;
      const relative = profile.data?.profile?.relatives?.find(item => item.id === id);
      if (!relative) { setState({ status: "missing" }); return; }
      const records = (care.data?.records || []).filter(item => !item.archived);
      const weight = (vitals.data?.records || []).find(item => typeof item.weight === "number");
      setState({ status: "ready", relative, allergies: records.filter(item => item.kind === "allergy" && item.status === "active"), medications: records.filter(item => item.kind === "medication" && item.status === "active"), weight: weight?.weight ?? null });
    }).catch(() => active && setState({ status: "error" }));
    return () => { active = false; };
  }, [id]));

  async function remove() {
    if (removing) return;
    setRemoving(true); setError("");
    try {
      await api.delete(`/profile/relatives/${encodeURIComponent(id)}`, { data: { confirm: true } });
      navigation.navigate("Profile", { notice: `A ficha de ${firstName(state.relative?.name)} e os registros foram removidos.` });
    } catch (_) { setError("Não foi possível remover agora. Tente novamente."); setRemoving(false); }
  }

  const header = <View style={[s.nav, desktop && s.navDesktop]}>
    <CircleButton icon="chevron-left" label="Voltar" onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Profile")} colors={colors} size={40} />
    <Text style={s.navTitle}>Minha família</Text>
    {state.status === "ready" ? <CircleButton icon="pencil-outline" label="Editar dados" onPress={() => navigation.navigate("RelativeForm", { id })} colors={colors} size={40} /> : <View style={{ width: 40 }} />}
  </View>;

  if (state.status !== "ready") return <SafeAreaView style={[s.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>{header}
    <View style={s.center}>{state.status === "loading" ? <ActivityIndicator color={colors.primary} /> : <>
      <Text style={s.muted}>{state.status === "missing" ? "Este familiar não está mais na sua conta." : "Não foi possível carregar os dados."}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Profile")}><Text style={s.link}>Voltar ao perfil</Text></TouchableOpacity>
    </>}</View>
    {desktop ? <BottomTab navigation={navigation} active="Profile" /> : null}
  </SafeAreaView>;

  const { relative, allergies, medications, weight } = state;
  const name = firstName(relative.name);
  const age = relative.birthDate ? ageFromBirthDate(relative.birthDate) : relative.age;
  const subtitle = [relative.relation, age != null ? `${age} ${age === 1 ? "ano" : "anos"}` : null, sexLabel(relative.sex)].filter(Boolean).join(" · ") || "Familiar monitorado";
  const stats = [[relative.bloodType || "—", "sangue"], [weight != null ? `${String(weight).replace(".", ",")} kg` : "—", "peso"], [relative.heightCm ? `${(relative.heightCm / 100).toFixed(2).replace(".", ",")} m` : "—", "altura"]];
  const contact = relative.emergencyContact;
  const card = relative.emergencyCard?.enabled && relative.emergencyCard.publicId ? relative.emergencyCard : null;
  const openCare = kind => navigation.navigate(careRoutes[kind], { section: kind, personId: id, revision: Date.now() });

  const row = ([icon, color, label, value, onPress], index) => {
    const body = <>
      {index > 0 ? <View style={s.divider} /> : null}
      <RoundIcon name={icon} color={color} size={36} iconSize={18} />
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={[s.rowValue, value === "Não informado" && s.muted]} numberOfLines={2}>{value}</Text>
      {onPress ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </>;
    return onPress ? <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={s.row}>{body}</TouchableOpacity> : <View key={label} style={s.row}>{body}</View>;
  };
  const tint = { amber: colors.alertText || "#E0883A", red: colors.danger, green: colors.primary, rose: isDark ? "#EBA0B8" : "#C0607A", blue: colors.info || "#498DB4", teal: isDark ? "#72CAA9" : "#2E987E" };
  const none = "Não informado";

  return <SafeAreaView style={[s.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    {header}
    <ScrollView contentContainerStyle={[s.content, desktop && desktopWide, desktop && { paddingTop: 8 }]} showsVerticalScrollIndicator={false}>
      {notice ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar aviso" onPress={() => setNotice("")} style={s.notice}><Icon name="check-circle" size={18} color={colors.primary} /><Text style={s.noticeText}>{notice}</Text></TouchableOpacity> : null}
      <Columns ratio={1.3} left={<>
      <View style={[s.hero, heroShadow]}>
        <GlowBackground from={pal.deepB} to={pal.deepA} glow={pal.deepC} cx="100%" cy="0%" r="120%" stop={0.6} />
        <View style={s.heroTop}>
          <View style={s.avatar}><Text style={s.avatarText}>{initialsOf(relative.name)}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={s.heroName} numberOfLines={2}>{relative.name}</Text><Text style={s.heroSub}>{subtitle}</Text></View>
        </View>
        <View style={s.stats}>{stats.map(([value, label], index) => <View key={label} style={[s.stat, index > 0 && s.statLine]}><Text style={s.statValue}>{value}</Text><Text style={s.statLabel}>{label}</Text></View>)}</View>
        {relative.specialNeeds?.length ? <View style={s.flags}>{relative.specialNeeds.map(item => <View key={item} style={s.flag}><Text style={s.flagText}>{item}</Text></View>)}</View> : null}
      </View>

      <View style={s.list}>{[
        ["clipboard-pulse-outline", tint.amber, "Condições", relative.conditions?.length ? relative.conditions.join(", ") : none],
        ["shield-alert-outline", tint.red, "Alergias", allergies.length ? allergies.map(item => item.name).join(", ") : none, () => openCare("allergy")],
        ["pill", tint.green, "Remédios", medications.length ? `${medications.length} em uso` : none, () => openCare("medication")],
        ["account-heart-outline", tint.rose, "Emergência", contact ? [contact.name, contact.phone].filter(Boolean).join(" · ") : none],
        ["stethoscope", tint.blue, "Médico", relative.doctor || none]
      ].map(row)}</View>

      </>} right={<>
      <View style={s.list}>{[
        ["file-document-outline", tint.green, "Prontuário", "Exames, vacinas, consultas", () => navigation.navigate("History", { personId: id, revision: Date.now() })],
        ["heart-pulse", tint.blue, "Sinais vitais", "Pressão, glicose, peso", () => navigation.navigate("Vitals", { personId: id })],
        ["human-male-height", tint.teal, "IMC", "Na faixa certa para a idade", () => navigation.navigate("Bmi", { personId: id })],
        ...(card ? [["card-account-phone-outline", tint.rose, "Cartão de emergência", "Ver como fica", () => navigation.navigate("EmergencyPublic", { id: card.publicId })]] : [])
      ].map(row)}</View>
      {card ? <TouchableOpacity accessibilityRole="button" onPress={() => copyOrShare(emergencyUrl(card.publicId), `Cartão de emergência de ${name}`).then(result => result === "copied" && setNotice("Link do cartão copiado.")).catch(() => {})} style={s.copy}>
        <Icon name="content-copy" size={16} color={colors.primary} /><Text style={s.link}>Copiar link do cartão de {name}</Text>
      </TouchableOpacity> : null}

      {confirming ? <View style={[s.list, s.confirm]}>
        <Text style={s.confirmTitle}>Remover {name}?</Text>
        <Text style={s.muted}>Isso apaga a ficha e todos os registros de {name}: remédios, alergias, vacinas, consultas, exames, medições, relatos e links com médicos. Não dá para desfazer.</Text>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        <View style={s.confirmRow}>
          <TouchableOpacity accessibilityRole="button" onPress={() => { setConfirming(false); setError(""); }} style={[s.confirmButton, s.cancel]}><Text style={s.cancelText}>Cancelar</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: removing }} disabled={removing} onPress={remove} style={[s.confirmButton, s.danger]}>{removing ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.dangerText}>Remover</Text>}</TouchableOpacity>
        </View>
      </View> : <TouchableOpacity accessibilityRole="button" onPress={() => setConfirming(true)} style={s.removeRow}>
        <Icon name="trash-can-outline" size={18} color={colors.danger} /><Text style={s.removeText}>Remover {name} e os registros</Text>
      </TouchableOpacity>}
      </>} />
    </ScrollView>
    {desktop ? <BottomTab navigation={navigation} active="Profile" /> : null}
  </SafeAreaView>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, width: "100%", maxWidth: 560, alignSelf: "center" },
  navDesktop: { maxWidth: 1160, paddingHorizontal: 32, paddingTop: 34, paddingBottom: 12 },
  navTitle: { color: colors.text, fontFamily, fontSize: 16, fontWeight: "700" },
  content: { paddingHorizontal: 18, paddingBottom: 40, gap: 14, width: "100%", maxWidth: 560, alignSelf: "center" },
  notice: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 16, backgroundColor: colors.primaryLight },
  noticeText: { flex: 1, color: colors.text, fontFamily, fontSize: 13.5, lineHeight: 19 },
  hero: { borderRadius: 26, padding: 18, gap: 14, overflow: "hidden", marginTop: 4 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 2, borderColor: "rgba(255,255,255,0.32)", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontFamily, fontSize: 20, fontWeight: "800" },
  heroName: { color: "#FFFFFF", fontFamily, fontSize: 21, fontWeight: "800", letterSpacing: -0.3 },
  heroSub: { color: "rgba(255,255,255,0.85)", fontFamily, fontSize: 14, marginTop: 2 },
  stats: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 16 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 10 },
  statLine: { borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.15)" },
  statValue: { color: "#FFFFFF", fontFamily, fontSize: 17, fontWeight: "700" },
  statLabel: { color: "rgba(255,255,255,0.78)", fontFamily, fontSize: 11.5 },
  flags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  flag: { backgroundColor: "#8EF0D2", borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  flagText: { color: "#053C33", fontFamily, fontSize: 12, fontWeight: "700" },
  list: { backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 14, ...softShadow },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 },
  divider: { position: "absolute", top: 0, left: 48, right: 0, height: 1, backgroundColor: colors.border },
  rowLabel: { color: colors.text, fontFamily, fontSize: 15, fontWeight: "600", width: 96 },
  rowValue: { flex: 1, color: colors.text, fontFamily, fontSize: 14.5 },
  muted: { color: colors.textMuted, fontFamily, fontSize: 13.5, lineHeight: 19 },
  link: { color: colors.primary, fontFamily, fontSize: 14, fontWeight: "700" },
  copy: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 40, marginTop: -4 },
  removeRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 14, minHeight: 50, borderRadius: 18, backgroundColor: colors.surface, ...softShadow },
  removeText: { color: colors.danger, fontFamily, fontSize: 14.5, fontWeight: "600" },
  confirm: { padding: 16, gap: 10 },
  confirmTitle: { color: colors.text, fontFamily, fontSize: 17, fontWeight: "800" },
  confirmRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  confirmButton: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  cancel: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  cancelText: { color: colors.text, fontFamily, fontSize: 15, fontWeight: "700" },
  danger: { backgroundColor: "#C62828" },
  dangerText: { color: "#FFFFFF", fontFamily, fontSize: 15, fontWeight: "700" },
  error: { color: colors.danger, fontFamily, fontSize: 13 }
});
