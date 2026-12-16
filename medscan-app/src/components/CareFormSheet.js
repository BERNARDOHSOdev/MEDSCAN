// Bottom sheet to add or edit a medicine, allergy, vaccine or appointment.
// Same look as the vital signs form: one clear section at a time, chips for the
// common answers, dates that format themselves and a single save button.
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { Chips, ErrorText, Field, Footnote, IconBubble, PrimaryButton, Segmented, Sheet } from "./HealthUi";
import { careFormStatuses, careKinds, careStatuses } from "../utils/careRecords";
import { kindColors } from "../utils/kindColors";
import { COMMON_VACCINE_NAMES } from "../utils/vaccination";
import { NEXT_DOSE_SHIFTS, QUICK_TIMES, REACTIONS, SEVERITIES, SPECIALTIES, VACCINE_DOSES, maskDate, maskTime, shiftDisplayDate, timeList, toggleListText, toggleTime, todayDisplay } from "../utils/formMasks";

const HELP = {
  medication: "Copie o esquema da receita. Para uso eventual, anote a orientação nas observações e deixe pausado.",
  allergy: "Anote o que foi dito pelo profissional. Isso aparece no seu resumo e no cartão de emergência, se você ativar.",
  vaccine: "Copie da sua carteirinha. As datas aparecem no resumo e avisam quando uma dose estiver perto ou atrasada.",
  appointment: "Deixe suas perguntas anotadas antes e as orientações depois. Elas entram no Modo consulta."
};

export default function CareFormSheet({ form, setForm, personName, saving, error, onSave, onClose }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  if (!form) return null;
  const kind = form.kind, tint = kindColors(colors, isDark)[kind] || colors.primary;
  const set = key => value => setForm(current => ({ ...current, [key]: value }));
  const dateField = (key, label, hint, extra) => <View style={{ flex: 1, gap: 6 }}>
    <Field label={label} hint={hint} value={form[key] || ""} onChangeText={value => set(key)(maskDate(value))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} editable={!saving} />
    {extra}
  </View>;
  const today = key => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Usar hoje em ${key}`} disabled={saving} onPress={() => set(key)(todayDisplay())} style={styles.link}><Text style={styles.linkText}>Usar hoje</Text></TouchableOpacity>;
  const text = (key, label, placeholder, multiline, hint) => <Field key={key} label={label} hint={hint} value={form[key] || ""} onChangeText={set(key)} placeholder={placeholder} multiline={multiline} editable={!saving} />;
  const statuses = <View style={{ gap: 8 }}><Text style={styles.label}>Situação</Text><Segmented options={careFormStatuses[kind].map(id => ({ id, label: careStatuses[id] }))} value={form.status} onChange={value => !saving && set("status")(value)} /></View>;
  const section = title => <Text style={styles.section}>{title}</Text>;

  return <Sheet visible title={`${form._id ? "Editar" : "Adicionar"} ${careKinds[kind]?.singular || "registro"}`} onClose={onClose} busy={saving}
    footer={<><ErrorText>{error}</ErrorText><PrimaryButton title="Salvar" icon="check" loading={saving} onPress={onSave} color={tint} /></>}>
    <View style={styles.intro}>
      <IconBubble icon={careKinds[kind]?.icon || "plus"} color={tint} size={46} />
      <View style={{ flex: 1 }}><Text style={styles.introName} numberOfLines={1}>{personName}</Text><Text style={styles.introHelp}>{HELP[kind]}</Text></View>
    </View>

    {kind === "medication" ? <>
      {text("name", "Nome do medicamento", "Ex.: Losartana")}
      {text("dose", "Dose conforme a receita", "Ex.: 1 comprimido de 50 mg")}
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Horários</Text>
        <TimeChips color={tint} value={form.times} disabled={saving} onToggle={time => set("times")(toggleTime(form.times, time))} />
        <Field value={form.times || ""} onChangeText={set("times")} placeholder="08:00, 20:00" hint="Toque nos horários acima ou digite separados por vírgula." editable={!saving} />
      </View>
      <View style={styles.pair}>{dateField("startDate", "Início", "Opcional", today("startDate"))}{dateField("endDate", "Término", "Opcional")}</View>
      {statuses}
      {text("notes", "Observações", "Ex.: tomar em jejum", true)}
    </> : null}

    {kind === "allergy" ? <>
      {text("name", "Substância ou medicamento", "Ex.: Dipirona")}
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>O que aconteceu</Text>
        <ToggleChips color={tint} options={REACTIONS} text={form.reaction} disabled={saving} onChange={set("reaction")} />
        <Field value={form.reaction || ""} onChangeText={set("reaction")} placeholder="Descreva a reação" multiline editable={!saving} />
      </View>
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Gravidade (opcional)</Text>
        <Chips color={tint} options={SEVERITIES.map(id => ({ id, label: id }))} value={form.severity || ""} onChange={value => !saving && set("severity")(value)} color={colors.danger} />
        <Text style={styles.hint}>Conforme a orientação que você recebeu.</Text>
      </View>
      <View style={styles.pair}>{dateField("date", "Quando foi identificada", "Opcional")}</View>
      {statuses}
      {text("notes", "Observações", "Informações que deseja guardar", true)}
    </> : null}

    {kind === "vaccine" ? <>
      {text("name", "Vacina", "Ex.: Hepatite B")}
      <Chips color={tint} scroll options={COMMON_VACCINE_NAMES.map(id => ({ id, label: id }))} value={form.name} onChange={value => value && set("name")(value)} />
      <View style={{ gap: 8 }}><Text style={styles.label}>Dose</Text>
        <Chips color={tint} options={VACCINE_DOSES.map(id => ({ id, label: id }))} value={form.dose || ""} onChange={value => !saving && set("dose")(value)} /></View>
      {statuses}
      <View style={styles.pair}>{dateField("date", form.status === "planned" ? "Data prevista" : "Data em que tomou", "", today("date"))}</View>
      <View style={{ gap: 8 }}>
        <View style={styles.pair}>{dateField("nextDate", "Próxima dose", "Opcional, conforme a carteirinha")}</View>
        <Chips color={tint} scroll options={NEXT_DOSE_SHIFTS.map(item => ({ id: item.id, label: item.label }))} value="" onChange={id => { const item = NEXT_DOSE_SHIFTS.find(entry => entry.id === id); if (item && !saving) set("nextDate")(shiftDisplayDate(form.date, item.shift)); }} />
      </View>
      {text("lot", "Lote", "Como está na carteirinha")}
      {text("location", "Posto ou clínica", "Onde tomou")}
      {text("notes", "Observações", "Informações que deseja guardar", true)}
    </> : null}

    {kind === "appointment" ? <>
      {text("name", "Especialidade ou motivo", "Ex.: Cardiologia")}
      <Chips color={tint} scroll options={SPECIALTIES.map(id => ({ id, label: id }))} value={form.name} onChange={value => value && set("name")(value)} />
      {text("professional", "Profissional", "Nome de quem vai atender")}
      <View style={styles.pair}>
        {dateField("date", "Data", "")}
        <Field style={{ flex: 1 }} label="Horário" value={form.time || ""} onChangeText={value => set("time")(maskTime(value))} placeholder="HH:MM" keyboardType="number-pad" maxLength={5} editable={!saving} />
      </View>
      {text("location", "Local", "Clínica, posto ou atendimento online")}
      {statuses}
      {section("Antes da consulta")}
      {text("questions", "Perguntas que quero fazer", "Uma por linha. Ex.: O que mudou nos meus exames?", true)}
      {text("documents", "O que levar", "Exames recentes, receitas, documento", true)}
      {section("Depois da consulta")}
      {text("instructions", "Orientações recebidas", "O que o profissional orientou e os próximos passos", true)}
      {text("notes", "Observações", "Informações que deseja guardar", true)}
    </> : null}
    <Footnote>Os registros são seus e não substituem orientação profissional.</Footnote>
  </Sheet>;
}

// Chips that toggle one time in the "08:00, 20:00" text.
function TimeChips({ value, onToggle, disabled, color }) {
  const active = timeList(value);
  return <Chips color={tint} scroll options={QUICK_TIMES.map(id => ({ id, label: id, icon: active.includes(id) ? "check" : undefined }))} multiple value={active} onChange={next => { if (disabled) return; const changed = [...next.filter(id => !active.includes(id)), ...active.filter(id => !next.includes(id))][0]; if (changed) onToggle(changed); }} />;
}
// Chips that add or remove a phrase in a free text ("Urticária, Coceira").
function ToggleChips({ options, text, onChange, disabled, color }) {
  const active = String(text || "").split(",").map(item => item.trim());
  return <Chips color={tint} options={options.map(id => ({ id, label: id }))} multiple value={active} onChange={next => { if (disabled) return; const changed = [...next.filter(id => !active.includes(id)), ...active.filter(id => !next.includes(id))][0]; if (changed) onChange(toggleListText(text, changed)); }} />;
}

const createStyles = colors => StyleSheet.create({
  intro: { flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.background, borderRadius: 18, padding: 12 },
  introName: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  introHelp: { fontFamily, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 2 },
  label: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  hint: { fontFamily, fontSize: 12, color: colors.textMuted },
  section: { fontFamily, fontSize: 12, fontWeight: "800", letterSpacing: 1.1, textTransform: "uppercase", color: colors.textMuted, marginTop: 6 },
  pair: { flexDirection: "row", gap: 12 },
  link: { alignSelf: "flex-start", paddingVertical: 4 },
  linkText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary }
});
