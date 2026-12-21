// Cards of the exam gallery, shared by "Meus exames" and the doctor's page.
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { longDay, shortDay } from "../utils/healthDates";
import { formatLabel } from "../utils/examFiles";
import { ExamThumb } from "./ExamImage";
import { softShadow } from "./IosKit";

const GAP = 12;
export default function ExamGrid({ files, onOpen, source, hidden, nameOf, fullDate }) {
  const { styles } = useAppTheme(createStyles);
  const [width, setWidth] = useState(0);
  const columns = Math.max(2, Math.floor((width + GAP) / (188 + GAP)));
  const size = Math.floor((width - GAP * (columns - 1)) / columns);
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.grid}>
    {width ? files.map(file => {
      const details = [fullDate ? longDay(file.date) : shortDay(file.date), nameOf?.(file)].filter(Boolean).join(" · ");
      return <TouchableOpacity key={file._id} accessibilityRole="button" accessibilityLabel={`Abrir ${file.name}, ${longDay(file.date)}`} activeOpacity={0.85} onPress={() => onOpen(file)} style={[styles.card, softShadow, { width: size }]}>
        <View style={{ height: Math.round(size * 1.08), overflow: "hidden" }}>
          <ExamThumb file={file} source={source} hidden={hidden} />
          <View style={styles.badge}>{file.format === "photo" ? <MaterialCommunityIcons name="camera" size={13} color="#FFFFFF" /> : null}<Text style={styles.badgeText}>{formatLabel(file)}</Text></View>
        </View>
        <View style={styles.text}><Text numberOfLines={1} style={styles.name}>{file.name}</Text><Text numberOfLines={1} style={styles.muted}>{details}</Text></View>
      </TouchableOpacity>;
    }) : null}
  </View>;
}

const createStyles = colors => StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, width: "100%" },
  card: { borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" },
  badge: { position: "absolute", left: 8, bottom: 8, flexDirection: "row", alignItems: "center", gap: 4, height: 24, paddingHorizontal: 9, borderRadius: 999, backgroundColor: "rgba(10,39,34,0.86)" },
  badgeText: { fontFamily, fontSize: 12, fontWeight: "600", color: "#FFFFFF" },
  text: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 1, borderTopWidth: 1, borderColor: colors.border },
  name: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text },
  muted: { fontFamily, fontSize: 13, color: colors.textMuted }
});
