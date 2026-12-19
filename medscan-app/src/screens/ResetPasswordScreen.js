import React, { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AuthSheet, { SheetButton, SheetInput } from "../components/AuthSheet";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { looksLikeResetToken, newPasswordProblem } from "../utils/passwordReset";

// Opened from the e-mail link /redefinir-senha/<token>.
export default function ResetPasswordScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [token] = useState(route.params?.token || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [expired, setExpired] = useState(!looksLikeResetToken(token));

  // Take the token out of the address bar and browser history right away.
  useEffect(() => {
    if (route.params?.token) navigation.setParams({ token: undefined });
    const timer = setTimeout(() => {
      if (Platform.OS === "web" && typeof window !== "undefined" && window.history?.replaceState && /\/redefinir-senha\/./.test(window.location.pathname)) window.history.replaceState(window.history.state, "", "/redefinir-senha");
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  async function submit() {
    if (busy) return;
    const problem = newPasswordProblem(password, confirm);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const response = await api.post("/auth/reset-password", { token, password });
      setDone(response.data?.message || "Senha alterada.");
    } catch (failure) {
      const data = failure.response?.data;
      if (data?.code === "RESET_INVALID") setExpired(true);
      else setError(data?.message || "Não foi possível conectar. Tente de novo.");
    } finally { setBusy(false); }
  }

  const goLogin = () => navigation.reset({ index: 0, routes: [{ name: "Login" }] });
  return <AuthSheet back onBack={goLogin} title="Nova senha" accent="para sua conta." subtitle="Escolha uma senha que você não usa em outros sites." navigation={navigation}>
    {done ? <View style={styles.done} accessibilityRole="alert">
      <View style={styles.icon}><MaterialCommunityIcons name="shield-check-outline" size={30} color={colors.primary} /></View>
      <Text style={styles.title}>Senha alterada</Text>
      <Text style={styles.text}>{done}</Text>
      <SheetButton title="Entrar com a nova senha" icon="login" onPress={goLogin} />
    </View> : expired ? <View style={styles.done} accessibilityRole="alert">
      <View style={[styles.icon, { backgroundColor: colors.alertSurface }]}><MaterialCommunityIcons name="link-variant-off" size={30} color={colors.alertText} /></View>
      <Text style={styles.title}>Link expirado ou já usado</Text>
      <Text style={styles.text}>Este link não vale mais: ele expirou ou já foi usado. Peça um novo, ele chega em poucos minutos.</Text>
      <SheetButton title="Pedir novo link" icon="email-fast-outline" onPress={() => navigation.reset({ index: 1, routes: [{ name: "Login" }, { name: "ForgotPassword" }] })} />
    </View> : <>
      <SheetInput label="Nova senha" icon="lock-outline" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" editable={!busy} placeholder="Mínimo de 8 caracteres" />
      <SheetInput label="Repita a nova senha" icon="lock-check-outline" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" editable={!busy} placeholder="Digite de novo" returnKeyType="go" onSubmitEditing={submit} />
      <Text style={styles.hint}>Use letras maiúsculas, minúsculas e números. Ao salvar, sua conta sai de todos os aparelhos.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <SheetButton title="Salvar nova senha" icon="check" onPress={submit} loading={busy} />
    </>}
  </AuthSheet>;
}

const createStyles = colors => StyleSheet.create({
  done: { alignItems: "center", gap: 12, paddingVertical: 6 },
  icon: { width: 64, height: 64, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  title: { fontFamily, fontSize: 20, fontWeight: "800", color: colors.text },
  text: { fontFamily, fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: "center", marginBottom: 4 },
  hint: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  error: { color: colors.danger, fontFamily, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}1A`, overflow: "hidden" }
});
