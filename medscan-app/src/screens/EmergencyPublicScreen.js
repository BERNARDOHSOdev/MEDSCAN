import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import EmergencyCardView from "../components/EmergencyCardView";
import { Card, Empty, Footnote, Loading, Screen } from "../components/HealthUi";
import { readEmergencyCopy } from "../utils/emergencyCopy";
import { dateTimeLabel } from "../utils/healthDates";

// Opens without login: from the link/QR code (online) or from the copy saved
// on this device (welcome screen, works offline).
export default function EmergencyPublicScreen({ navigation, route }) {
  const { styles } = useAppTheme(createStyles);
  const id = route.params?.id;
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (id) {
        try { const response = await api.get(`/public/emergency/${encodeURIComponent(id)}`); if (active) setCard(response.data); return; }
        catch (failure) { if (failure.response?.status === 404) { if (active) setError(failure.response.data?.message || "Cartão não encontrado."); return; } }
      }
      const copy = await readEmergencyCopy();
      if (!active) return;
      if (copy && (!id || copy.publicId === id)) { setCard(copy); setOffline(true); }
      else setError(id ? "Sem conexão para abrir este cartão. Tente de novo." : "Nenhum cartão de emergência salvo neste aparelho.");
    }
    load().finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id]);

  return <Screen narrow navigation={navigation} title="Cartão de emergência" bottomTab={false} onBack={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Welcome")}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ligar para o SAMU, 192" onPress={() => Linking.openURL("tel:192")} style={styles.samu}><MaterialCommunityIcons name="phone-alert" size={24} color="#FFFFFF" /><Text style={styles.samuText}>Ligar para o SAMU · 192</Text></TouchableOpacity>
    {loading ? <Loading /> : null}
    {!loading && !card ? <Card><Empty icon="card-account-details-outline" title="Cartão indisponível" text={error} /></Card> : null}
    {card ? <EmergencyCardView card={card} /> : null}
    {card ? <Footnote>{offline ? "Cópia salva neste aparelho. " : ""}Informações preenchidas pela própria pessoa{card.updatedAt ? `, atualizadas em ${dateTimeLabel(card.updatedAt)}` : ""}. Não substituem avaliação médica.</Footnote> : null}
  </Screen>;
}

const createStyles = () => StyleSheet.create({
  samu: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#C62828", borderRadius: 18, minHeight: 58 },
  samuText: { fontFamily, fontSize: 17, fontWeight: "800", color: "#FFFFFF" }
});
