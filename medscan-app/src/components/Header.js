import { useAppTheme } from "../context/ThemeContext";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fontFamily } from "../constants/theme";
import { useDesktop } from "../utils/responsive";
import { HeroBackground, PALETTE, heroShadow } from "./IosKit";

export default function Header({
  title,
  subtitle,
  onBack,
  onNotificationsPress,
  showBell = true,
  showSettings = false,
  right
}) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light;
  const desktop = useDesktop();
  // On a computer the card is a single slim row: back, title and actions.
  if (desktop) return <View style={[styles.header, styles.headerDesktop]}>
    <HeroBackground pal={pal} />
    {onBack ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} style={styles.glass} activeOpacity={0.8}>
      <MaterialCommunityIcons name="arrow-left" size={22} color="#FFFFFF" />
    </TouchableOpacity> : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
    </View>
    {right}
    {showBell && onNotificationsPress ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Notificações" style={styles.glass} activeOpacity={0.85} onPress={onNotificationsPress}>
      <MaterialCommunityIcons name="bell-outline" size={22} color="#FFFFFF" />
    </TouchableOpacity> : null}
  </View>;
  return (
    <View style={styles.header}>
      <HeroBackground pal={pal} />
      <View style={styles.top}>
        {onBack ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} style={styles.glass} activeOpacity={0.8}>
          <MaterialCommunityIcons name="arrow-left" size={22} color="#FFFFFF" />
        </TouchableOpacity> : <View />}
        <View style={styles.actions}>
          {right}
          {showBell && onNotificationsPress ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Notificações" style={styles.glass} activeOpacity={0.85} onPress={onNotificationsPress}>
            <MaterialCommunityIcons name="bell-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity> : null}
          {showSettings ? <View style={styles.glass}><MaterialCommunityIcons name="cog-outline" size={22} color="#FFFFFF" /></View> : null}
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.title} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

// White pill for the page's main action inside the desktop header.
export function HeaderAction({ label, text, icon = "plus", onPress, disabled, color = "#0E3B33" }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label || text} onPress={onPress} disabled={disabled} activeOpacity={0.85} style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: "#FFFFFF", opacity: disabled ? 0.5 : 1 }}>
    <MaterialCommunityIcons name={icon} size={19} color={color} /><Text style={{ fontFamily, fontSize: 14, fontWeight: "700", color }}>{text}</Text>
  </TouchableOpacity>;
}

const createStyles = (colors) => StyleSheet.create({
  headerDesktop: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 20, paddingHorizontal: 22, marginBottom: 4 },
  header: { marginBottom: 22, padding: 20, borderRadius: 28, overflow: "hidden", gap: 4, ...heroShadow },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16, minHeight: 40 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  glass: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  title: { color: "#FFFFFF", fontFamily, fontSize: 30, lineHeight: 34, fontWeight: "700", letterSpacing: -0.4 },
  subtitle: { marginTop: 2, color: "rgba(255,255,255,0.8)", fontFamily, fontSize: 14, lineHeight: 21 }
});
