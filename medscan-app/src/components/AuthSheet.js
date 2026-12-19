import React, { useState } from "react";
import { ActivityIndicator, ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import MedscanWordmark from "./MedscanWordmark";
import { softShadow } from "./IosKit";

const photo = require("../../assets/auth-medical.png");

// Login and sign-up frame: the clinic photo on top, the form on a rounded
// card that overlaps it (iPhone style). On wide screens the photo fills the
// page and the card is centred.
export default function AuthSheet({ title, accent, subtitle, navigation, back, onBack, topRight, header, children, footer }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { width } = useWindowDimensions();
  const desktop = width >= 1000;
  const goBack = onBack || (() => navigation.navigate("Welcome"));
  return <View style={styles.screen}>
    <ImageBackground source={photo} resizeMode="cover" imageStyle={desktop ? styles.photoImageDesktop : styles.photoImage} style={desktop ? StyleSheet.absoluteFill : styles.photo} accessible={false}>
      <LinearGradient colors={desktop ? ["rgba(4,22,25,0.9)", "rgba(4,22,25,0.55)", "rgba(4,22,25,0.9)"] : ["rgba(4,22,25,0.5)", "rgba(4,30,30,0.5)", "rgba(4,36,34,0.9)"]} style={StyleSheet.absoluteFill} />
    </ImageBackground>
    <SafeAreaView style={styles.safe} edges={["top", "bottom", "left", "right"]}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView style={styles.safe} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={[styles.column, desktop && styles.columnDesktop]}>
            <View style={styles.top}>
              <View style={styles.brand}><View style={styles.mark}><MaterialCommunityIcons name="heart-pulse" size={20} color="#FFFFFF" /></View><MedscanWordmark size={20} dark="#FFFFFF" light="#8EF0D2" /></View>
              <Pressable accessibilityRole="button" accessibilityLabel={back ? "Voltar" : "Voltar ao início"} onPress={goBack} style={styles.glass}>
                <MaterialCommunityIcons name={back ? "chevron-left" : "home-variant-outline"} size={16} color="#FFFFFF" /><Text style={styles.glassText}>{back ? "Voltar" : "Início"}</Text>
              </Pressable>
            </View>
            <View style={styles.headline}>
              {header}
              <Text accessibilityRole="header" style={styles.title}>{title}{accent ? <Text style={styles.accent}>{"\n"}{accent}</Text> : null}</Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <View style={styles.card}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

export function SheetInput({ label, icon, secureTextEntry = false, style, hasError, ...props }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return <View style={[styles.field, style]}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.control, focused && styles.controlFocus, hasError && { borderColor: colors.danger }, props.editable === false && { opacity: 0.6 }]}>
      <MaterialCommunityIcons name={icon} size={20} color={focused ? colors.primary : colors.textMuted} />
      <TextInput {...props} accessibilityLabel={label} secureTextEntry={secureTextEntry && !visible} autoCapitalize={props.autoCapitalize || "none"} autoCorrect={false}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholderTextColor={colors.textMuted} selectionColor={colors.primary}
        style={[styles.input, Platform.OS === "web" && { outlineStyle: "none" }]} />
      {secureTextEntry ? <Pressable accessibilityRole="button" accessibilityLabel={visible ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`} onPress={() => setVisible(v => !v)} style={styles.eye}>
        <MaterialCommunityIcons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
      </Pressable> : null}
    </View>
  </View>;
}

export function SheetButton({ title, onPress, loading, icon = "arrow-right", secondary }) {
  const { colors, styles } = useAppTheme(createStyles);
  const fg = secondary ? colors.primary : "#FFFFFF";
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy: Boolean(loading), disabled: Boolean(loading) }} disabled={loading} onPress={onPress}
    style={[styles.button, secondary && styles.buttonSecondary, loading && { opacity: 0.7 }]}>
    <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    {loading ? <ActivityIndicator color={fg} /> : icon ? <MaterialCommunityIcons name={icon} size={20} color={fg} /> : null}
  </TouchableOpacity>;
}

const createStyles = colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  photo: { position: "absolute", top: 0, left: 0, right: 0, height: 430 },
  photoImage: { width: "100%", height: "100%" },
  photoImageDesktop: { width: "100%", height: "100%" },
  safe: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 28 },
  column: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18 },
  columnDesktop: { maxWidth: 500, paddingTop: 24 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10 },
  brand: { flexDirection: "row", alignItems: "center", gap: 9 },
  mark: { width: 34, height: 34, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  glass: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.16)" },
  glassText: { color: "#FFFFFF", fontFamily, fontSize: 13, fontWeight: "600" },
  headline: { paddingTop: 30, paddingBottom: 34, paddingHorizontal: 4 },
  title: { color: "#FFFFFF", fontFamily, fontSize: 34, lineHeight: 37, fontWeight: "800", letterSpacing: -0.7 },
  accent: { color: "#8EF0D2" },
  subtitle: { color: "rgba(255,255,255,0.88)", fontFamily, fontSize: 15.5, lineHeight: 22, marginTop: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 28, padding: 18, gap: 14, ...softShadow, shadowOpacity: 0.16 },
  footer: { alignItems: "center", paddingTop: 16, gap: 4 },
  field: { gap: 6, minWidth: 0 },
  label: { color: colors.textMuted, fontFamily, fontSize: 12.5, fontWeight: "700" },
  control: { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingLeft: 14, paddingRight: 6, flexDirection: "row", alignItems: "center", gap: 10 },
  controlFocus: { borderColor: colors.primary },
  input: { flex: 1, minWidth: 0, minHeight: 50, color: colors.text, fontFamily, fontSize: 16, paddingVertical: 10, paddingRight: 8 },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 54, borderRadius: 999, backgroundColor: colors.hero, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, shadowColor: "#075E52", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.22, shadowRadius: 18, elevation: 4 },
  buttonSecondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, shadowOpacity: 0, elevation: 0 },
  buttonText: { fontFamily, fontSize: 16, fontWeight: "700" }
});
