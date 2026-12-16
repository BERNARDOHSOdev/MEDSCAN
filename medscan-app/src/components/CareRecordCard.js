// One saved medicine, allergy, vaccine or appointment in the lists of CareScreen.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { IconBubble, Pill, PrimaryButton, toneColor } from "./HealthUi";
import { careKinds, careStatuses, displayDate } from "../utils/careRecords";
import { kindColors } from "../utils/kindColors";
import { vaccineStatus } from "../utils/vaccination";

const STATUS_TONE = { active: "green", administered: "green", completed: "green", paused: "amber", planned: "amber", scheduled: "amber", inactive: "gray", cancelled: "gray" };

function lines(record) {
  const rows = [];
  if (record.kind === "medication") {
    if (record.dose) rows.push(["pill", record.dose]);
    if ((record.times || []).length) rows.push(["clock-outline", `Todos os dias · ${record.times.join(" • ")}`]);
    if (record.startDate || record.endDate) rows.push(["calendar-range", [record.startDate && `Início ${displayDate(record.startDate)}`, record.endDate && `Término ${displayDate(record.endDate)}`].filter(Boolean).join(" · ")]);
  } else if (record.kind === "vaccine") {
    if (record.dose) rows.push(["numeric", record.dose]);
    if (record.date) rows.push(["calendar-check-outline", displayDate(record.date)]);
    if (record.nextDate) rows.push(["calendar-arrow-right", `Próxima dose em ${displayDate(record.nextDate)}`]);
    if (record.lot) rows.push(["barcode", `Lote ${record.lot}`]);
  } else if (record.kind === "appointment") {
    if (record.professional) rows.push(["account-outline", record.professional]);
    if (record.date) rows.push(["calendar-clock", `${displayDate(record.date)}${record.time ? ` às ${record.time}` : ""}`]);
  } else {
    if (record.reaction) rows.push(["alert-circle-outline", record.reaction]);
    if (record.severity) rows.push(["gauge", `Gravidade: ${record.severity}`]);
    if (record.date) rows.push(["calendar-check-outline", `Identificada em ${displayDate(record.date)}`]);
  }
  if (record.location) rows.push(["map-marker-outline", record.location]);
  return rows;
}

export default function CareRecordCard({ record, today, busy, onEdit, onArchive, children }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const vaccine = record.kind === "vaccine" && !record.archived ? vaccineStatus(record, today) : null;
  const tint = toneColor(STATUS_TONE[record.status] || "gray", colors);
  return <View style={styles.card}>
    <View style={styles.head}>
      <IconBubble icon={careKinds[record.kind].icon} color={kindColors(colors, isDark)[record.kind] || colors.primary} size={44} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.title}>{record.name}</Text>
        <View style={styles.pills}>
          <Pill label={`${careStatuses[record.status] || ""}${record.archived ? " · Arquivado" : ""}`} color={tint} />
          {vaccine && !["done", "unscheduled"].includes(vaccine.id) ? <Pill label={vaccine.label} color={toneColor(vaccine.tone, colors)} icon={vaccine.id === "late" ? "alert-circle-outline" : "calendar-clock"} /> : null}
        </View>
      </View>
    </View>
    {lines(record).map(([icon, text]) => <View key={icon + text} style={styles.line}><MaterialCommunityIcons name={icon} size={17} color={colors.textMuted} /><Text style={styles.lineText}>{text}</Text></View>)}
    {record.notes ? <Text style={styles.notes}>{record.notes}</Text> : null}
    <View style={styles.actions}>
      <View style={{ flex: 1 }}><PrimaryButton title="Editar" icon="pencil-outline" variant="soft" disabled={busy} onPress={onEdit} /></View>
      <View style={{ flex: 1 }}><PrimaryButton title={record.archived ? "Restaurar" : "Arquivar"} icon={record.archived ? "archive-arrow-up-outline" : "archive-outline"} variant="soft" color={colors.textMuted} disabled={busy} onPress={onArchive} /></View>
    </View>
    {children}
  </View>;
}

const createStyles = colors => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: "row", gap: 12, alignItems: "center" },
  title: { fontFamily, fontSize: 17, fontWeight: "700", color: colors.text },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  line: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  lineText: { flex: 1, fontFamily, fontSize: 14, lineHeight: 20, color: colors.text },
  notes: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 }
});
