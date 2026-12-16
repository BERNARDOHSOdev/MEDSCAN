import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";

// Consent shown before the first AI analysis. It names the services that will
// receive the data (read from the API, which knows which ones are switched on)
// and says how to take the consent back.
export default function AiConsentModal({ visible, onAccept, onClose }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [providers, setProviders] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setError("");
    api.get("/ai/consent").then(({ data }) => active && setProviders(data.providers || [])).catch(() => active && setProviders([]));
    return () => { active = false; };
  }, [visible]);
  async function accept() {
    setSaving(true); setError("");
    try { await api.post("/ai/consent"); onAccept(); }
    catch (_error) { setError("Não foi possível registrar sua escolha. Tente de novo."); }
    finally { setSaving(false); }
  }
  const names = providers?.length ? providers.join(", ") : "Google (Gemini)";
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <ScrollView contentContainerStyle={{ gap: 12 }}>
          <View style={styles.icon}><MaterialCommunityIcons name="shield-lock-outline" size={30} color={colors.primary} /></View>
          <Text style={styles.eyebrow}>ANTES DE ENVIAR PARA A IA</Text>
          <Text style={styles.title}>Seus dados, sua decisão</Text>
          <Text style={styles.text}>Para gerar a orientação, o MEDSCAN envia o texto do seu relato e a imagem anexada, se houver, para {providers == null ? "o serviço de IA" : <Text style={styles.strong}>{names}</Text>}. O serviço processa os dados só para responder a esta análise.</Text>
          <View style={styles.point}><MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.primary} /><Text style={styles.pointText}>Não enviamos seu nome, e-mail ou outros registros do prontuário.</Text></View>
          <View style={styles.point}><MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.primary} /><Text style={styles.pointText}>Sinais de emergência são verificados antes, no próprio MEDSCAN, sem IA.</Text></View>
          <View style={styles.point}><MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.primary} /><Text style={styles.pointText}>Você pode retirar o consentimento quando quiser em Perfil › Uso de IA e dados.</Text></View>
          {providers == null ? <ActivityIndicator color={colors.primary} /> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </ScrollView>
        <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={accept} style={[styles.primary, saving && { opacity: 0.6 }]}><Text style={styles.primaryText}>{saving ? "Salvando…" : "Concordar e enviar"}</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={onClose} style={styles.secondary}><Text style={styles.secondaryText}>Agora não</Text></TouchableOpacity>
      </View>
    </View>
  </Modal>;
}

const createStyles = colors => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#0009", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 34, gap: 10, maxHeight: "90%", width: "100%", maxWidth: 560, alignSelf: "center" },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: "center", marginBottom: 6 },
  icon: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  eyebrow: { fontFamily, fontSize: 11, letterSpacing: 1.3, fontWeight: "700", color: colors.primary, textAlign: "center" },
  title: { fontFamily, fontSize: 22, fontWeight: "800", color: colors.text, textAlign: "center" },
  text: { fontFamily, fontSize: 15, lineHeight: 22, color: colors.text },
  strong: { fontWeight: "800" },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  pointText: { flex: 1, fontFamily, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  error: { fontFamily, fontSize: 13, color: colors.danger },
  primary: { backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, alignItems: "center", marginTop: 6 },
  primaryText: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.surface },
  secondary: { borderRadius: 16, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: colors.border },
  secondaryText: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.primary }
});

// Settings panel: shows the current choice and lets the person take it back.
export function AiConsentPanel() {
  const { colors, styles } = useAppTheme(createStyles);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/ai/consent").then(({ data }) => setState(data)).catch(() => setError("Não foi possível carregar sua escolha.")); }, []);
  async function change(accept) {
    setBusy(true); setError("");
    try { const { data } = accept ? await api.post("/ai/consent") : await api.delete("/ai/consent"); setState(data); }
    catch (_error) { setError("Não foi possível salvar. Tente de novo."); }
    finally { setBusy(false); }
  }
  if (!state) return error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={colors.primary} />;
  const accepted = Boolean(state.consent);
  return <View style={{ gap: 12 }}>
    <View style={styles.point}><MaterialCommunityIcons name={accepted ? "check-decagram" : "close-octagon-outline"} size={20} color={accepted ? colors.primary : colors.textMuted} /><Text style={[styles.text, { flex: 1 }]}>{accepted ? `Consentimento dado em ${new Date(state.consent.acceptedAt).toLocaleDateString("pt-BR")}.` : "Você não autorizou o envio de dados para a IA. As análises por IA ficam bloqueadas até você aceitar."}</Text></View>
    <Text style={styles.pointText}>Serviços que recebem o relato e a imagem anexada: <Text style={styles.strong}>{(state.providers || []).join(", ")}</Text>. Seus registros de medicamentos, medições e dados de cadastro não são enviados.</Text>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => change(!accepted)} style={accepted ? styles.secondary : styles.primary}><Text style={accepted ? styles.secondaryText : styles.primaryText}>{busy ? "Salvando…" : accepted ? "Retirar consentimento" : "Autorizar envio para a IA"}</Text></TouchableOpacity>
  </View>;
}
