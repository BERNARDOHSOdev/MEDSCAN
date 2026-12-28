import React from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { joinSigns, riskText } from "../utils/answerText";
import { GlowBackground, HeroBackground, PALETTE, heroShadow } from "./IosKit";

// Red warning with the call buttons. Used in the chat and on the orientation page.
export function EmergencyCard({ signs = [], selfHarm }) {
  return <View accessibilityRole="alert" style={styles.emergency}>
    <View style={styles.row}><MaterialCommunityIcons name="phone-alert" size={24} color="white" /><Text style={styles.eyebrow}>Possível emergência</Text></View>
    <Text style={styles.emergencyTitle}>Ligue 192 agora</Text>
    <Text style={styles.copy}>Seu relato menciona: {signs.join(", ").toLowerCase().replace(/\bavc\b/g, "AVC")}. Não espere pelo aplicativo. Se puder, fique com alguém por perto e não dirija.</Text>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ligar para o SAMU, 192" onPress={() => Linking.openURL("tel:192")} style={styles.call}><MaterialCommunityIcons name="phone" size={22} color="#B42318" /><Text style={styles.callText}>Ligar para o SAMU · 192</Text></TouchableOpacity>
    {selfHarm ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ligar para o CVV, 188" onPress={() => Linking.openURL("tel:188")} style={[styles.call, styles.callSoft]}><MaterialCommunityIcons name="hand-heart-outline" size={22} color="white" /><Text style={[styles.callText, { color: "white" }]}>Conversar com o CVV · 188</Text></TouchableOpacity> : null}
  </View>;
}

// Reminder kept in the answer after the person dismissed the red warning.
export const emergencyReminder = notice => notice
  ? `Se ${notice.selfHarm ? "você estiver em risco, ligue 192. O CVV atende 24 horas pelo 188" : "piorar ou tiver dúvida, ligue 192"}.` : "";

// Short orientation inside the chat. The full page opens only on tap.
export default function AnswerCard({ analysis, updated, onOpen }) {
  const { isDark } = useAppTheme(emptyStyles);
  const result = analysis.result || analysis;
  const report = result.report || {};
  const risk = analysis.riskLevel || result.riskLevel;
  const urgent = risk === "Alto";
  const signs = joinSigns(report.redFlags || []);
  const reminder = emergencyReminder(result.emergencyNotice);
  return <View style={[styles.card, heroShadow]}>
    {urgent ? <GlowBackground from="#963F31" to="#5A2118" glow="#C8644F" /> : <HeroBackground pal={isDark ? PALETTE.dark : PALETTE.light} />}
    <View style={styles.row}><MaterialCommunityIcons name={urgent ? "alert-circle-outline" : "stethoscope"} size={16} color="rgba(255,255,255,0.8)" /><Text style={styles.eyebrow}>{updated ? "Orientação atualizada" : "Sua orientação"}</Text></View>
    <Text style={styles.title}>{analysis.possibleCondition || result.possibleCondition || "Orientação de saúde"}</Text>
    <View style={styles.pill}><Text style={styles.pillText}>{riskText(risk)}</Text></View>
    {updated && result.whatChanged ? <View style={styles.changed}><Text style={styles.changedText}>{result.whatChanged}</Text></View> : null}
    <Text selectable style={styles.copy}>{analysis.recommendation || result.recommendation || report.summary}</Text>
    {reminder ? <Text style={[styles.copy, { fontWeight: "600" }]}>{reminder}</Text> : null}
    {signs ? <View style={styles.warn}>
      <MaterialCommunityIcons name="alert-outline" size={20} color="#F5CA91" style={{ marginTop: 1 }} />
      <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.warnTitle}>Procure atendimento se aparecer</Text><Text style={styles.warnText}>{signs}</Text></View>
    </View> : null}
    <TouchableOpacity accessibilityRole="button" onPress={onOpen} style={styles.open}><Text style={styles.openText}>Ver análise completa</Text><MaterialCommunityIcons name="chevron-right" size={22} color="#075E52" /></TouchableOpacity>
  </View>;
}

const emptyStyles = () => ({});
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  eyebrow: { color: "rgba(255,255,255,0.8)", fontFamily, fontSize: 13, fontWeight: "500", flex: 1 },
  card: { borderRadius: 26, padding: 18, gap: 10, overflow: "hidden" },
  title: { color: "white", fontFamily, fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.4 },
  pill: { alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 11, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)" },
  pillText: { color: "white", fontFamily, fontSize: 13, fontWeight: "600" },
  changed: { backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 },
  changedText: { color: "white", fontFamily, fontSize: 14, lineHeight: 20 },
  copy: { color: "white", fontFamily, fontSize: 15, lineHeight: 22 },
  warn: { flexDirection: "row", gap: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.18)", paddingTop: 12, marginTop: 2 },
  warnTitle: { color: "#F8DDB4", fontFamily, fontSize: 14, fontWeight: "600" },
  warnText: { color: "white", fontFamily, fontSize: 14, lineHeight: 20 },
  open: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48, paddingLeft: 18, paddingRight: 12, borderRadius: 999, backgroundColor: "white", marginTop: 4 },
  openText: { color: "#075E52", fontFamily, fontSize: 15, fontWeight: "700" },
  emergency: { backgroundColor: "#B42318", borderRadius: 26, padding: 20, gap: 10 },
  emergencyTitle: { fontFamily, fontSize: 28, fontWeight: "700", color: "white", letterSpacing: -0.5 },
  call: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "white", borderRadius: 999, minHeight: 54, paddingHorizontal: 12, marginTop: 4 },
  callSoft: { backgroundColor: "#FFFFFF22" },
  callText: { fontFamily, fontSize: 16, fontWeight: "700", color: "#B42318" }
});
