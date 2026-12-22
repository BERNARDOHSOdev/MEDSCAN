import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import VitalSlider from "./VitalSlider";
import { MEASUREMENT_CONTEXTS, clampStep, measuredAtLabel, parseMeasuredAt, validateVitalForm } from "../utils/vitalTypes";

const pad = value => String(value).padStart(2, "0");
const dateText = date => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
const timeText = date => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
const display = (value, field) => field.decimals ? Number(value).toFixed(field.decimals).replace(".", ",") : String(value);

export default function VitalRecordModal({ type, personId, personName, visible, start, onClose, onSaved }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const [values, setValues] = useState({});
  const [measuredAt, setMeasuredAt] = useState(new Date());
  const [editingDate, setEditingDate] = useState(false);
  const [dateInput, setDateInput] = useState("");
  const [timeInput, setTimeInput] = useState("");
  const [context, setContext] = useState(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    if (!visible || !type) return;
    const now = new Date();
    setValues(Object.fromEntries(type.fields.map(field => [field.key, start?.[field.key] ?? field.initial])));
    setMeasuredAt(now); setDateInput(dateText(now)); setTimeInput(timeText(now)); setEditingDate(false);
    setContext(null); setNote(""); setError(""); setEditing(null);
  }, [visible, type]);

  if (!type) return null;
  const color = isDark ? type.darkColor : type.color;

  function confirmDate() {
    try { setMeasuredAt(parseMeasuredAt(dateInput, timeInput)); setEditingDate(false); setError(""); }
    catch (failure) { setError(failure.message); }
  }
  async function save() {
    if (saving) return;
    let when = measuredAt;
    if (editingDate) { try { when = parseMeasuredAt(dateInput, timeInput); } catch (failure) { setError(failure.message); return; } }
    const problem = validateVitalForm(type, values);
    if (problem) { setError(problem); return; }
    setSaving(true); setError("");
    try {
      const payload = Object.fromEntries(type.fields.map(field => [field.key, Number(String(values[field.key]).replace(",", "."))]));
      await api.post("/monitoring", { ...payload, context, note: note.trim(), monitoredPersonId: personId, measuredAt: when.toISOString() });
      onSaved?.();
    } catch (failure) { setError(failure.response?.status === 401 ? "Sua sessão terminou. Entre na sua conta para salvar o registro." : failure.response?.data?.message || "Não foi possível salvar. Verifique a conexão e tente de novo."); }
    finally { setSaving(false); }
  }

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => !saving && onClose()}>
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.top}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} disabled={saving} style={styles.close}><MaterialCommunityIcons name="close" size={24} color={colors.text} /></TouchableOpacity>
          <View style={styles.topCopy}><Text style={styles.topTitle}>Novo registro</Text><Text style={styles.topSubtitle}>{type.title}</Text></View>
          <View style={styles.close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {personName ? <Text style={styles.person}>Registrando para {personName}</Text> : null}
          <View style={styles.card}>
            <View style={styles.dateRow}>
              <View style={[styles.dateIcon, { backgroundColor: colors.primaryLight }]}><MaterialCommunityIcons name="calendar-blank-outline" size={20} color={colors.primary} /></View>
              <View style={{ flex: 1 }}><Text style={styles.caption}>Data e horário</Text><Text style={styles.dateValue}>{measuredAtLabel(measuredAt)}</Text></View>
              <TouchableOpacity accessibilityRole="button" onPress={() => editingDate ? confirmDate() : setEditingDate(true)} style={styles.alter}><Text style={styles.alterText}>{editingDate ? "Confirmar" : "Alterar"}</Text><MaterialCommunityIcons name={editingDate ? "check" : "chevron-right"} size={18} color={colors.primary} /></TouchableOpacity>
            </View>
            {editingDate ? <View style={styles.dateInputs}>
              <TextInput accessibilityLabel="Data da medição" value={dateInput} onChangeText={setDateInput} placeholder="dd/mm/aaaa" placeholderTextColor={colors.textMuted} keyboardType="numbers-and-punctuation" style={[styles.input, styles.dateInput, { flexGrow: 1.4 }]} />
              <TextInput accessibilityLabel="Horário da medição" value={timeInput} onChangeText={setTimeInput} placeholder="hh:mm" placeholderTextColor={colors.textMuted} keyboardType="numbers-and-punctuation" style={[styles.input, styles.dateInput, { flexGrow: 1 }]} />
            </View> : null}
          </View>

          {type.fields.map(field => {
            const value = values[field.key] ?? field.initial;
            const step = delta => setValues(current => ({ ...current, [field.key]: clampStep(Number(String(current[field.key] ?? field.initial).replace(",", ".")) + delta, field) }));
            return <View key={field.key} style={styles.fieldBlock}>
              <Text style={styles.label}>{field.label}</Text>
              <View style={styles.valueRow}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Diminuir ${field.label}`} onPress={() => step(-field.step)} style={[styles.round, { backgroundColor: `${color}26` }]}><MaterialCommunityIcons name="minus" size={24} color={color} /></TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Digitar ${field.label}`} onPress={() => setEditing(field.key)} style={styles.valueCenter}>
                  {editing === field.key
                    ? <TextInput autoFocus value={String(value)} onChangeText={text => setValues(current => ({ ...current, [field.key]: text.replace(/[^0-9.,]/g, "") }))} onBlur={() => setEditing(null)} keyboardType="decimal-pad" style={[styles.bigValue, styles.bigInput, { borderColor: color }]} />
                    : <Text style={styles.bigValue}>{display(Number(String(value).replace(",", ".")) || 0, field)}</Text>}
                  <Text style={styles.unit}>{field.unit}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Aumentar ${field.label}`} onPress={() => step(field.step)} style={[styles.round, { backgroundColor: `${color}26` }]}><MaterialCommunityIcons name="plus" size={24} color={color} /></TouchableOpacity>
              </View>
              <VitalSlider field={field} value={Number(String(value).replace(",", "."))} color={color} onChange={next => setValues(current => ({ ...current, [field.key]: next }))} />
            </View>;
          })}

          <Text style={styles.label}>Contexto da medição</Text>
          <Text style={styles.hint}>Ajuda você e o profissional de saúde a comparar medições parecidas.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.contexts}>
            {MEASUREMENT_CONTEXTS.map(item => {
              const active = context === item.id;
              return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setContext(active ? null : item.id)} style={[styles.contextCard, active && { borderColor: colors.primary, backgroundColor: colors.selectedSurface }]}>
                <View style={[styles.contextIcon, { backgroundColor: `${item.color}22` }]}><MaterialCommunityIcons name={item.icon} size={22} color={item.color} /></View>
                <Text style={[styles.contextText, active && { color: colors.primary, fontWeight: "700" }]} numberOfLines={2}>{item.label}</Text>
              </TouchableOpacity>;
            })}
          </ScrollView>

          <Text style={styles.label}>Observações (opcional)</Text>
          <TextInput value={note} onChangeText={setNote} maxLength={500} multiline placeholder="Ex.: medi no braço esquerdo, sentado" placeholderTextColor={colors.textMuted} style={[styles.input, styles.note]} />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={save} style={[styles.save, saving && { opacity: 0.6 }]}><Text style={styles.saveText}>{saving ? "Salvando…" : "Salvar registro"}</Text></TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  topCopy: { flex: 1, alignItems: "center" },
  topTitle: { fontFamily, fontSize: 18, fontWeight: "700", color: colors.text },
  topSubtitle: { fontFamily, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  content: { width: "100%", maxWidth: 560, alignSelf: "center", padding: 18, paddingBottom: 32, gap: 12 },
  person: { fontFamily, fontSize: 12, color: colors.textMuted, textAlign: "center" },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 12 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  dateIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  caption: { fontFamily, fontSize: 11, color: colors.textMuted },
  dateValue: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 2 },
  alter: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingLeft: 8 },
  alterText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },
  dateInputs: { flexDirection: "row", gap: 10, width: "100%" },
  // Web inputs have an intrinsic width; a zero basis lets both fit inside the card.
  dateInput: { flexBasis: 0, flexShrink: 1, minWidth: 0, width: 0 },
  input: { fontFamily, fontSize: 15, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  fieldBlock: { gap: 6, marginTop: 4 },
  label: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 6 },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted, marginTop: -6 },
  valueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  valueCenter: { alignItems: "center", flex: 1 },
  bigValue: { fontFamily, fontSize: 46, fontWeight: "800", color: colors.text, letterSpacing: -1, textAlign: "center" },
  bigInput: { minWidth: 140, borderBottomWidth: 2, paddingVertical: 0 },
  unit: { fontFamily, fontSize: 13, color: colors.textMuted, marginTop: -2 },
  contexts: { gap: 10, paddingVertical: 4, paddingRight: 8 },
  contextCard: { width: 92, minHeight: 96, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", padding: 8, gap: 8 },
  contextIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  contextText: { fontFamily, fontSize: 12, color: colors.text, textAlign: "center" },
  note: { minHeight: 64, textAlignVertical: "top" },
  error: { fontFamily, fontSize: 13, color: colors.danger, fontWeight: "600" },
  footer: { padding: 16, paddingTop: 10, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  save: { width: "100%", maxWidth: 560, alignSelf: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, alignItems: "center" },
  saveText: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.surface }
});
