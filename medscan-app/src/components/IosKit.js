// Shared pieces of the iPhone-like look used on Início, Prontuário, Monitorar
// and Perfil: dark green gradient hero cards with a soft glow, mint cards,
// round tinted icons, large page titles and grouped lists.
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Defs, LinearGradient as SvgLinear, Polyline, RadialGradient, Rect, Stop } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fontFamily } from "../constants/theme";
import { sparkPoints } from "../utils/homeOverview";

export const PALETTE = {
  light: { deepA: "#0A2722", deepB: "#13493F", deepC: "#1C6B5B", mintA: "#EAF6F1", mintB: "#CDEBDF", mintInk: "#0E3B33", recA: "#127A66", recB: "#0B3F36", recGlow: "#2FA88C", soft: "#F1F5F3" },
  dark: { deepA: "#0B2621", deepB: "#124A3F", deepC: "#1E7564", mintA: "#122823", mintB: "#163A31", mintInk: "#D8F2E8", recA: "#0F5A4C", recB: "#08241F", recGlow: "#1E7564", soft: "#18231F" }
};

export const softShadow = { shadowColor: "#10231F", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 22, elevation: 2 };
export const heroShadow = { shadowColor: "#0A2722", shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.22, shadowRadius: 30, elevation: 6 };

export function GlowBackground({ from, to, glow, glowOpacity = 1, cx = "100%", cy = "0%", r = "120%", stop = 0.55 }) {
  const id = React.useId().replace(/:/g, "");
  return <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
    <Defs>
      <SvgLinear id={`l${id}`} x1="0" y1="0" x2="0.75" y2="1"><Stop offset="0" stopColor={from} /><Stop offset="0.7" stopColor={to} /><Stop offset="1" stopColor={to} /></SvgLinear>
      <RadialGradient id={`r${id}`} cx={cx} cy={cy} r={r} fx={cx} fy={cy} gradientUnits="objectBoundingBox"><Stop offset="0" stopColor={glow} stopOpacity={glowOpacity} /><Stop offset={stop} stopColor={glow} stopOpacity="0" /></RadialGradient>
    </Defs>
    <Rect x="0" y="0" width="100%" height="100%" fill={`url(#l${id})`} />
    <Rect x="0" y="0" width="100%" height="100%" fill={`url(#r${id})`} />
  </Svg>;
}

// Dark green hero background, same as the next-medicine card on Início.
export function HeroBackground({ pal }) {
  return <GlowBackground from={pal.deepB} to={pal.deepA} glow={pal.deepC} />;
}

export function Sparkline({ values, color, height = 26, marginTop = 8 }) {
  const [width, setWidth] = useState(0);
  const points = sparkPoints(values, width, height, 3);
  return <View style={{ height, marginTop }} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {points.length ? <Svg width={width} height={height}>
      <Polyline points={points.map(point => `${point.x},${point.y}`).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg> : null}
  </View>;
}

export function RoundIcon({ name, color, size = 44, iconSize, border }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: `${color}26`, ...(border ? { borderWidth: 1, borderColor: border } : null) }}>
    <MaterialCommunityIcons name={name} size={iconSize || Math.round(size * 0.48)} color={color} />
  </View>;
}

export function CircleButton({ icon, onPress, label, colors, children, dark, pal, size = 44 }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: dark ? pal.deepA : colors.surface, ...(dark ? null : softShadow) }}>
    {children || <MaterialCommunityIcons name={icon} size={Math.round(size * 0.47)} color={dark ? "#FFFFFF" : colors.text} />}
  </TouchableOpacity>;
}

// onBack: only used on a computer, where the back button sits beside the title.
export function PageHeader({ eyebrow, title, colors, right, desktop, onBack }) {
  return <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: desktop && onBack ? 16 : 10, marginTop: 4 }}>
    {desktop && onBack ? <CircleButton icon="arrow-left" label="Voltar" onPress={onBack} colors={colors} /> : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      {eyebrow ? <Text style={{ fontFamily, fontSize: 13, fontWeight: "500", color: colors.textMuted }} numberOfLines={1}>{eyebrow}</Text> : null}
      <Text accessibilityRole="header" style={{ fontFamily, fontSize: desktop ? 36 : 32, fontWeight: "700", letterSpacing: -0.8, color: colors.text, marginTop: 2 }}>{title}</Text>
    </View>
    {right ? <View style={{ flexDirection: "row", gap: 8 }}>{right}</View> : null}
  </View>;
}

export function SectionTitle({ title, action, onAction, colors, first }) {
  return <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: first ? 8 : 14, marginHorizontal: 4 }}>
    <Text accessibilityRole="header" style={{ fontFamily, fontSize: 19, fontWeight: "700", letterSpacing: -0.4, color: colors.text }}>{title}</Text>
    {action ? <TouchableOpacity accessibilityRole="button" onPress={onAction}><Text style={{ fontFamily, fontSize: 14, fontWeight: "600", color: colors.primary }}>{action}</Text></TouchableOpacity> : null}
  </View>;
}

// iOS switch colors.
export const switchColors = colors => ({ trackColor: { false: colors.switchOff || colors.border, true: "#2FA88C" }, thumbColor: "#FFFFFF", activeThumbColor: "#FFFFFF" });
