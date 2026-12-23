// One large, easy to hit row of "Visual simples": icon, title and one line.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { RoundIcon, softShadow } from "./IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";

export default function SimpleRow({ icon, color, title, text, urgent, onPress }) {
  const { colors, styles } = useAppTheme(createStyles);
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} onPress={onPress} style={styles.row}>
    <RoundIcon name={icon} color={color} size={54} iconSize={27} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
      <Text style={[styles.text, urgent && { color: colors.danger, fontWeight: "600" }]} numberOfLines={2}>{text}</Text>
    </View>
    <MaterialCommunityIcons name="chevron-right" size={26} color={colors.textMuted} />
  </TouchableOpacity>;
}

const createStyles = colors => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 88, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 26, backgroundColor: colors.surface, ...softShadow },
  title: { fontFamily, fontSize: 18, lineHeight: 23, fontWeight: "600", letterSpacing: -0.3, color: colors.text },
  text: { fontFamily, fontSize: 13.5, lineHeight: 18, color: colors.textMuted, marginTop: 2 }
});
