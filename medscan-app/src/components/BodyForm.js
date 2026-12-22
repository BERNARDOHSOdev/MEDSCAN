// Birth date, sex, height and pregnancy, asked on the IMC screen. With `only`
// it asks just what is missing; without it, everything can be corrected.
import React, { useState } from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { SheetButton, SheetInput } from "./AuthSheet";
import { switchColors } from "./IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { localDate } from "../utils/careRecords";
import { bodyFormOf, bodyPayload } from "../utils/bodyForm";
import { maskDate } from "../utils/registerForm";

export default function BodyForm({ person, only, onSaved, onCancel }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [form, setForm] = useState(() => bodyFormOf(person, only));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = key => value => { setForm(current => ({ ...current, [key]: value })); setError(""); };
  const asks = key => !only || only.includes(key);

  async function save() {
    const { error: problem, payload } = bodyPayload(form, person, only, localDate(new Date()));
    if (problem) { setError(problem); return; }
    setSaving(true);
    try { const { data } = await api.put("/profile/body", { personId: person.id, ...payload }); onSaved(data); }
    catch (failure) { setError(failure.response?.data?.message || "Não foi possível salvar. Verifique a conexão e tente de novo."); setSaving(false); }
  }

  const toggle = (key, title, hint) => <View style={styles.toggle}>
    <View style={{ flex: 1 }}><Text style={styles.toggleTitle}>{title}</Text>{hint ? <Text style={styles.hint}>{hint}</Text> : null}</View>
    <Switch accessibilityLabel={title} value={form[key]} onValueChange={set(key)} {...switchColors(colors)} />
  </View>;
  const pregnancy = form.sex === "female" && (only ? only.includes("pregnancy") : form.pregnant);

  return <View style={{ gap: 14 }}>
    {asks("birthDate") ? <SheetInput label="Data de nascimento" icon="cake-variant-outline" value={form.birthDate} onChangeText={text => set("birthDate")(maskDate(text))} keyboardType="number-pad" placeholder="dd/mm/aaaa" maxLength={10} /> : null}
    {asks("sex") ? <View style={{ gap: 6 }}><Text style={styles.label}>Sexo biológico</Text>
      <View style={styles.seg}>{[["female", "Feminino"], ["male", "Masculino"], ...(only ? [] : [["na", "Não informar"]])].map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="button" accessibilityState={{ selected: form.sex === id }} onPress={() => set("sex")(id)} style={[styles.segItem, form.sex === id && styles.segOn]}><Text style={[styles.segText, form.sex === id && { color: colors.surface }]}>{label}</Text></TouchableOpacity>)}</View>
    </View> : null}
    {asks("height") ? <SheetInput label="Altura em metros" icon="human-male-height" value={form.height} onChangeText={set("height")} keyboardType="decimal-pad" placeholder="Ex.: 1,65" maxLength={5} /> : null}
    {!only && form.sex === "female" ? toggle("pregnant", "Está grávida", "O IMC dá lugar ao ganho de peso esperado.") : null}
    {pregnancy ? <>
      <SheetInput label="Semanas de gravidez hoje" icon="calendar-heart" value={form.weeks} onChangeText={text => set("weeks")(text.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="Ex.: 24" maxLength={2} />
      <SheetInput label="Peso antes da gravidez, em kg" icon="scale-bathroom" value={form.weightBefore} onChangeText={set("weightBefore")} keyboardType="decimal-pad" placeholder="Ex.: 61,5" maxLength={6} />
      {toggle("multiple", "São gêmeos ou mais")}
      {only ? <TouchableOpacity accessibilityRole="button" onPress={() => { setForm(current => ({ ...current, pregnant: !current.pregnant })); setError(""); }} style={styles.link}><Text style={styles.linkText}>{form.pregnant ? "Não está mais grávida" : "Voltar: está grávida"}</Text></TouchableOpacity> : null}
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <SheetButton title={only && !form.pregnant && only.includes("pregnancy") ? "Salvar sem gravidez" : "Salvar"} icon="check" loading={saving} onPress={save} />
    {onCancel ? <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={styles.link}><Text style={styles.linkText}>Cancelar</Text></TouchableOpacity> : null}
  </View>;
}

const createStyles = colors => StyleSheet.create({
  label: { color: colors.textMuted, fontFamily, fontSize: 12.5, fontWeight: "700" },
  seg: { flexDirection: "row", gap: 6 },
  segItem: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  segOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  segText: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text, textAlign: "center" },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  toggleTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  hint: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  error: { fontFamily, fontSize: 13.5, fontWeight: "600", color: colors.danger },
  link: { minHeight: 40, alignItems: "center", justifyContent: "center" },
  linkText: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary }
});
