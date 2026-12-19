import { authColors as colors } from "../constants/authTheme";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { readEmergencyCopy } from "../utils/emergencyCopy";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AuthLayout from "../components/AuthLayout";
import AuthButton from "../components/AuthButton";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";

export default function WelcomeScreen({ navigation }) {
  const [emergency, setEmergency] = useState(false);
  const { user, token } = useAuth();
  // Opening the installed app with a saved session goes straight to Início.
  useEffect(() => { if (user && token) navigation.reset({ index: 0, routes: [{ name: "Home" }] }); }, [user, token]);
  useEffect(() => { readEmergencyCopy().then(card => setEmergency(Boolean(card?.enabled))).catch(() => {}); }, []);
  return <AuthLayout welcome eyebrow="SEU PRÓXIMO PASSO COMEÇA AQUI" title={"Sua saúde,\n"} accent="em primeiro plano." subtitle="Entenda o que sente. Conecte seu histórico. Descubra um jeito mais simples de cuidar de você." navigation={navigation}>
    <View style={styles.features}>
    {[
      ["creation", "Orientação com IA"],
      ["clipboard-text-outline", "Prontuário"],
      ["heart-pulse", "Monitoramento"]
    ].map(([icon,title]) => <View key={title} style={styles.feature}><MaterialCommunityIcons name={icon} size={18} color={colors.primary} /><Text style={styles.label}>{title}</Text></View>)}
    </View>
    <View style={styles.actions}>
      <AuthButton title="Criar minha conta" onPress={() => navigation.navigate("Register")} />
      <AuthButton title="Já tenho uma conta" secondary onPress={() => navigation.navigate("Login")} />
      {emergency ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("EmergencyPublic")} style={styles.emergency}><MaterialCommunityIcons name="card-account-details-star-outline" size={20} color="#C62828" /><Text style={styles.emergencyText}>Cartão de emergência</Text></TouchableOpacity> : null}
    </View>
  </AuthLayout>;
}
const styles = StyleSheet.create({
  features: { flexDirection: "row", flexWrap: "wrap", columnGap: 20, rowGap: 14, paddingVertical: 4 },
  feature: { flexDirection: "row", alignItems: "center", gap: 7 },
  actions: { gap: 12, maxWidth: 400, width: "100%", marginTop: 6 },
  emergency: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: "#F2C4C4", backgroundColor: "#FFF5F5" },
  emergencyText: { fontFamily, fontSize: 15, fontWeight: "700", color: "#C62828" },
  label: { fontFamily, fontSize: 11, color: colors.textMuted }
});
