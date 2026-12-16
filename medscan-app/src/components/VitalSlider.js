import React, { useRef, useState } from "react";
import { Text, View } from "react-native";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { clampStep } from "../utils/vitalTypes";

// Lightweight slider built on the responder system, so it works the same on
// Android, iOS and web without an extra native dependency.
export default function VitalSlider({ field, value, color, onChange }) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const left = useRef(0);
  const span = field.max - field.min;
  const ratio = Math.min(1, Math.max(0, ((Number(value) || field.min) - field.min) / span));
  function update(event) {
    if (!width) return;
    const x = event.nativeEvent.pageX - left.current;
    onChange(clampStep(field.min + (x / width) * span, field));
  }
  return <View style={{ paddingHorizontal: 4 }}>
    <View
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={event => { left.current = event.nativeEvent.pageX - event.nativeEvent.locationX; update(event); }}
      onResponderMove={update}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={field.label}
      accessibilityValue={{ min: field.min, max: field.max, now: Number(value) || field.min }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={event => onChange(clampStep((Number(value) || field.min) + (event.nativeEvent.actionName === "increment" ? field.step : -field.step), field))}
      style={{ height: 36, justifyContent: "center" }}
    >
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: colors.border }}>
        <View style={{ width: `${ratio * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: `${ratio * 100}%`, marginLeft: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 6, borderColor: color, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 }} />
    </View>
    <View pointerEvents="none" style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
      {field.ticks.map(tick => <Text key={tick} style={{ fontFamily, fontSize: 11, color: colors.textMuted }}>{tick}</Text>)}
    </View>
  </View>;
}
