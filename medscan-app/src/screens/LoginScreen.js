import { useAppTheme } from "../context/ThemeContext";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import AuthSheet, { SheetButton, SheetInput } from "../components/AuthSheet";
import { switchColors } from "../components/IosKit";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import { USE_COOKIE_AUTH } from "../api/client";

export default function LoginScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { login, loading, user, token } = useAuth();
  const [remember, setRemember] = useState(true);
  const canRemember = Platform.OS === "web" && !USE_COOKIE_AUTH;

  // Already signed in (saved session): skip the form.
  useEffect(() => {
    if (user && token && !loading && !route.params?.returnToPrevious) navigation.reset({ index: 0, routes: [{ name: "Home" }] });
  }, [user, token]);
  const [errorMessage, setErrorMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleLogin() {
    if (loading) {
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage("Informe e-mail e senha para continuar.");
      return;
    }

    setErrorMessage("");
    try {
      await login(email.trim().toLowerCase(), password, remember);
      if (route.params?.returnToPrevious && navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.reset({ index: 0, routes: [{ name: "Home" }] });
      }
    } catch (error) {
      setErrorMessage(error.message || "Não foi possível conectar. Tente novamente.");
    }
  }

  return (
    <AuthSheet title="Seu cuidado" accent="continua aqui." subtitle="Entre e retome de onde parou." navigation={navigation}
      footer={<Text style={styles.hint}>Saúde, com um novo olhar.</Text>}>
      {route.params?.logoutWarning ? <Text accessibilityRole="alert" style={styles.error}>{route.params.logoutWarning}</Text> : null}
      <SheetInput label="E-mail" icon="email-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" editable={!loading} placeholder="seuemail@exemplo.com" />
      <SheetInput label="Senha" icon="lock-outline" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" editable={!loading} returnKeyType="go" onSubmitEditing={handleLogin} placeholder="Sua senha" />
      <Pressable accessibilityRole="link" onPress={() => navigation.navigate("ForgotPassword", { email: email.trim() })} style={styles.forgot}><Text style={styles.link}>Esqueci minha senha</Text></Pressable>
      {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
      {loading ? <Text style={styles.hint}>Conectando com segurança. O primeiro acesso pode levar até um minuto.</Text> : null}
      {canRemember ? <View style={styles.remember}>
        <Switch accessibilityLabel="Manter conectado neste aparelho" value={remember} onValueChange={setRemember} disabled={loading} {...switchColors(colors)} />
        <View style={{ flex: 1 }}><Text style={styles.rememberTitle}>Manter conectado neste aparelho</Text><Text style={styles.hintLeft}>{remember ? "Você não precisa entrar de novo ao abrir o app. A sessão termina após 7 dias sem uso ou quando você sair." : "Use em aparelhos compartilhados: a sessão termina ao fechar o app."}</Text></View>
      </View> : null}
      {Platform.OS !== "web" ? <Text style={styles.hintLeft}>Por segurança, entre novamente ao fechar o aplicativo.</Text> : null}
      <SheetButton title="Entrar na minha conta" onPress={handleLogin} loading={loading} />
      <View style={styles.linkRow}>
        <Text style={styles.hint}>Ainda não tem conta?</Text>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Register")} style={styles.linkButton}><Text style={styles.link}>Criar conta</Text></Pressable>
      </View>
    </AuthSheet>
  );
}

const createStyles = colors => StyleSheet.create({
  remember: { flexDirection: "row", alignItems: "center", gap: 12 },
  rememberTitle: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: 2 },
  error: { color: colors.danger, fontFamily, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}1A`, overflow: "hidden" },
  hint: { fontFamily, fontSize: 13, color: colors.textMuted, textAlign: "center" },
  hintLeft: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  forgot: { alignSelf: "flex-end", minHeight: 36, justifyContent: "center", marginTop: -8 },
  linkButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  linkRow: { alignSelf: "center", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 4, marginTop: -6 },
  link: { color: colors.primary, fontWeight: "700", fontFamily, fontSize: 14 }
});
