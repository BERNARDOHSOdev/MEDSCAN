import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AuthSheet, { SheetButton, SheetInput } from "../components/AuthSheet";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";

// "Esqueci minha senha": asks for the e-mail and sends a one-time link. The
// answer never says whether the e-mail has an account.
export default function ForgotPasswordScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [email, setEmail] = useState(route.params?.email || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [unavailable, setUnavailable] = useState("");

  async function submit() {
    if (busy) return;
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) { setError("Informe o e-mail da sua conta."); return; }
    setBusy(true); setError("");
    try {
      const response = await api.post("/auth/forgot-password", { email: value });
      setSent(response.data?.message || "Se este e-mail tiver uma conta, enviamos um link.");
    } catch (failure) {
      const data = failure.response?.data;
      if (data?.code === "EMAIL_NOT_CONFIGURED") setUnavailable(data.message);
      else setError(data?.message || "Não foi possível conectar. Tente de novo.");
    } finally { setBusy(false); }
  }

  const goLogin = () => navigation.navigate("Login");
  return <AuthSheet back onBack={goLogin} title="Esqueceu" accent="a senha?" subtitle="Enviamos um link para você criar uma nova." navigation={navigation}>
    {sent ? <View style={styles.done} accessibilityRole="alert">
      <View style={styles.icon}><MaterialCommunityIcons name="email-check-outline" size={30} color={colors.primary} /></View>
      <Text style={styles.title}>Confira seu e-mail</Text>
      <Text style={styles.text}>{sent}</Text>
      <SheetButton title="Voltar para entrar" icon="login" onPress={goLogin} />
      <SheetButton secondary title="Não chegou? Enviar de novo" icon="refresh" onPress={() => setSent("")} />
    </View> : unavailable ? <View style={styles.done} accessibilityRole="alert">
      <View style={[styles.icon, { backgroundColor: colors.alertSurface }]}><MaterialCommunityIcons name="email-off-outline" size={30} color={colors.alertText} /></View>
      <Text style={styles.title}>Indisponível no momento</Text>
      <Text style={styles.text}>{unavailable}</Text>
      <SheetButton title="Voltar para entrar" icon="login" onPress={goLogin} />
    </View> : <>
      <Text style={styles.textLeft}>Digite o e-mail da sua conta. O link vale por 30 minutos e só pode ser usado uma vez.</Text>
      <SheetInput label="E-mail" icon="email-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" editable={!busy} placeholder="seuemail@exemplo.com" returnKeyType="send" onSubmitEditing={submit} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <SheetButton title="Enviar link" icon="send-outline" onPress={submit} loading={busy} />
    </>}
  </AuthSheet>;
}

const createStyles = colors => StyleSheet.create({
  done: { alignItems: "center", gap: 12, paddingVertical: 6 },
  icon: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  title: { fontFamily, fontSize: 20, fontWeight: "800", color: colors.text },
  text: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: "center", marginBottom: 4 },
  textLeft: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  error: { color: colors.danger, fontFamily, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}1A`, overflow: "hidden" }
});
