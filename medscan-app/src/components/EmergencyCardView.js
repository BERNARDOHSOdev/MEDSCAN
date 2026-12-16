import React from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";

const RED = "#C62828";

// The card as first responders see it: high contrast, large type, tap to call.
export default function EmergencyCardView({ card, interactive = true }) {
  const { colors, styles } = useAppTheme(createStyles);
  const call = phone => interactive && Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`);
  const block = (icon, title, text) => text ? <View style={styles.block}><View style={styles.blockHead}><MaterialCommunityIcons name={icon} size={18} color={RED} /><Text style={styles.blockTitle}>{title}</Text></View><Text style={styles.blockText}>{text}</Text></View> : null;
  return <View style={styles.card}>
    <View style={styles.top}>
      <View style={styles.cross}><MaterialCommunityIcons name="medical-bag" size={22} color={RED} /></View>
      <View style={{ flex: 1 }}><Text style={styles.topLabel}>INFORMAÇÕES DE EMERGÊNCIA</Text><Text style={styles.name} numberOfLines={2}>{card.fullName || "Seu nome"}</Text></View>
      {card.bloodType ? <View style={styles.blood}><Text style={styles.bloodLabel}>SANGUE</Text><Text style={styles.bloodValue}>{card.bloodType}</Text></View> : null}
    </View>
    <View style={styles.body}>
      {block("alert-octagon-outline", "Alergias", card.allergies)}
      {block("clipboard-pulse-outline", "Condições de saúde", card.conditions)}
      {block("pill", "Medicamentos em uso", card.medications)}
      {block("needle", "Vacinas", card.vaccines)}
      {block("information-outline", "Observações", card.notes)}
      {card.organDonor ? <View style={styles.donor}><MaterialCommunityIcons name="hand-heart-outline" size={18} color={colors.primary} /><Text style={styles.donorText}>Doador(a) de órgãos</Text></View> : null}
      {!card.allergies && !card.conditions && !card.medications && !card.vaccines && !card.notes ? <Text style={styles.blockText}>Nenhuma informação médica preenchida.</Text> : null}
      {card.contacts?.length ? <View style={{ gap: 8 }}>
        <View style={styles.blockHead}><MaterialCommunityIcons name="phone-outline" size={18} color={RED} /><Text style={styles.blockTitle}>Contatos de emergência</Text></View>
        {card.contacts.map(contact => <TouchableOpacity key={contact.phone + contact.name} accessibilityRole="button" accessibilityLabel={`Ligar para ${contact.name}`} disabled={!interactive} onPress={() => call(contact.phone)} style={styles.contact}>
          <View style={{ flex: 1 }}><Text style={styles.contactName}>{contact.name}{contact.relation ? <Text style={styles.contactRelation}> · {contact.relation}</Text> : null}</Text><Text style={styles.contactPhone}>{contact.phone}</Text></View>
          <View style={styles.callIcon}><MaterialCommunityIcons name="phone" size={20} color="#FFFFFF" /></View>
        </TouchableOpacity>)}
      </View> : null}
    </View>
  </View>;
}

const createStyles = colors => StyleSheet.create({
  card: { borderRadius: 24, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  top: { flexDirection: "row", alignItems: "center", gap: 12, padding: 18, backgroundColor: RED },
  cross: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  topLabel: { fontFamily, fontSize: 11, fontWeight: "800", letterSpacing: 1.2, color: "#FFE3E3" },
  name: { fontFamily, fontSize: 22, fontWeight: "800", color: "#FFFFFF" },
  blood: { alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  bloodLabel: { fontFamily, fontSize: 9, fontWeight: "800", letterSpacing: 1, color: RED },
  bloodValue: { fontFamily, fontSize: 22, fontWeight: "900", color: RED },
  body: { padding: 18, gap: 16 },
  block: { gap: 4 },
  blockHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  blockTitle: { fontFamily, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, color: colors.textMuted, textTransform: "uppercase" },
  blockText: { fontFamily, fontSize: 17, lineHeight: 24, color: colors.text, fontWeight: "600" },
  donor: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  donorText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary },
  contact: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.background },
  contactName: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text },
  contactRelation: { fontWeight: "500", color: colors.textMuted },
  contactPhone: { fontFamily, fontSize: 15, color: colors.text, marginTop: 2 },
  callIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#1E8E3E", alignItems: "center", justifyContent: "center" }
});
