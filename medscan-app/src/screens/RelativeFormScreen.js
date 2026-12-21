import React, { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SheetButton, SheetInput } from "../components/AuthSheet";
import { CircleButton, softShadow, switchColors } from "../components/IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import api from "../api/client";
import { fontFamily } from "../constants/theme";
import { BLOOD_TYPES, RELATIONS, RELATIVE_CONDITIONS, SPECIAL_NEEDS, ageFromBirthDate, emptyMedicine, emptyRelativeForm, maskDate, relativeFollowUps, relativePayload, validateRelativeStep } from "../utils/relativeForm";
import { parseBirthDate } from "../utils/registerForm";

// "+5531988880000" -> "(31) 98888-0000"; anything else is kept as typed.
const formatPhone = value => {
  const digits = String(value || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return value || "";
};
const firstName = name => String(name || "").trim().split(/\s+/)[0] || "";

// Adds (or edits) a relative in 4 short steps, like the account sign-up.
// Only the name is required; allergies and medicines become real records in
// the relative's prontuário once they are saved.
export default function RelativeFormScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { user } = useAuth();
  const editId = route.params?.id || null;
  const [current, setCurrent] = useState(null);
  const [loadingCurrent, setLoadingCurrent] = useState(Boolean(editId));
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyRelativeForm);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const set = field => value => setForm(state => ({ ...state, [field]: value }));
  const toggle = (field, item) => setForm(state => ({ ...state, [field]: state[field].includes(item) ? state[field].filter(x => x !== item) : [...state[field], item] }));
  const setMedicine = (index, field) => value => setForm(state => ({ ...state, medications: state.medications.map((item, i) => i === index ? { ...item, [field]: value } : item) }));

  useEffect(() => {
    if (!editId) return undefined;
    let active = true;
    api.get("/profile").then(response => {
      if (!active) return;
      const relative = response.data?.profile?.relatives?.find(person => person.id === editId);
      if (!relative) { setErrorMessage("Familiar não encontrado."); return; }
      setCurrent(relative); setForm(emptyRelativeForm(relative));
    }).catch(() => active && setErrorMessage("Não foi possível carregar os dados. Tente de novo.")).finally(() => active && setLoadingCurrent(false));
    return () => { active = false; };
  }, [editId]);

  const editing = Boolean(editId);
  const who = firstName(form.name) || "essa pessoa";
  const close = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Profile");
  function back() { setErrorMessage(""); if (step > 0) setStep(step - 1); else close(); }
  function next() {
    const problem = validateRelativeStep(step, form, { editing });
    if (problem) { setErrorMessage(problem); return; }
    setErrorMessage("");
    if (step < 3) setStep(step + 1); else finish();
  }

  async function finish() {
    if (saving) return;
    setSaving(true);
    try {
      const body = relativePayload(form, { editing });
      const response = editing ? await api.put(`/profile/relatives/${encodeURIComponent(editId)}`, body) : await api.post("/profile/relatives", body);
      const saved = response.data;
      // The relative exists now. Records are best effort: one failing never
      // undoes the others, and they can be added later in the prontuário.
      const results = await Promise.allSettled(relativeFollowUps(form, saved.id).map(request => api.request(request)));
      const failed = results.filter(result => result.status === "rejected").length;
      navigation.replace("Relative", { id: saved.id, notice: failed ? `${saved.name} foi salvo, mas ${failed} ${failed === 1 ? "item não entrou" : "itens não entraram"} no prontuário. Adicione pelo prontuário.` : editing ? "Alterações salvas." : `${firstName(saved.name)} foi adicionado à sua família.` });
    } catch (error) {
      setErrorMessage(error.response?.data?.message || error.message || "Não foi possível salvar. Tente novamente.");
    } finally { setSaving(false); }
  }

  const chip = (label, on, onPress) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}><Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text></TouchableOpacity>;
  const toggleRow = (icon, color, title, text, value, onChange) => <View key={title} style={styles.toggleRow}>
    <View style={[styles.toggleIcon, { backgroundColor: `${color}26` }]}><MaterialCommunityIcons name={icon} size={19} color={color} /></View>
    <View style={{ flex: 1 }}><Text style={styles.toggleTitle}>{title}</Text><Text style={styles.hint}>{text}</Text></View>
    <Switch accessibilityLabel={title} value={value} onValueChange={onChange} {...switchColors(colors)} />
  </View>;
  const group = (label, children, note) => <View style={{ gap: 8 }}>
    {label ? <Text style={styles.groupLabel}>{label}</Text> : null}
    <View style={styles.card}>{children}</View>
    {note ? <Text style={styles.note}>{note}</Text> : null}
  </View>;

  const birthIso = parseBirthDate(form.birthDate);
  const age = birthIso ? ageFromBirthDate(birthIso) : null;
  const titles = [
    [editing ? "Dados de" : "Quem você", editing ? `${who}` : "vai acompanhar?", "Só o nome é obrigatório. O resto ajuda o médico e a IA a entender melhor."],
    ["Corpo e", "cuidados especiais", editing ? "Tudo opcional." : "Tudo opcional. O peso vira a primeira medição em Sinais vitais."],
    [`Saúde de ${who}`, "", editing ? "Alergias e remédios ficam no prontuário, onde você edita cada um." : `Alergias e remédios entram direto no prontuário de ${who}.`],
    [editing ? "Avisos e" : "Combinado", editing ? "permissões" : `com ${who}?`, editing ? "Você muda isso quando quiser." : "São dados de saúde de outra pessoa. Confirme que ela (ou quem responde por ela) concorda."]
  ][step];

  const steps = [
    <>
      {group(null, <>
        <SheetInput label="Nome" icon="account-outline" value={form.name} onChangeText={set("name")} placeholder="Nome completo" autoCapitalize="words" maxLength={80} />
        {form.useAge
          ? <SheetInput label="Idade (opcional)" icon="cake-variant-outline" value={form.age} onChangeText={set("age")} keyboardType="number-pad" placeholder="Idade em anos" maxLength={3} />
          : <SheetInput label={age != null ? `Data de nascimento · ${age} ${age === 1 ? "ano" : "anos"}` : "Data de nascimento (opcional)"} icon="cake-variant-outline" value={form.birthDate} onChangeText={text => set("birthDate")(maskDate(text))} keyboardType="number-pad" placeholder="dd/mm/aaaa" maxLength={10} />}
      </>, <Text>{form.useAge ? "Sabe a data? " : "Não sabe a data? "}<Text accessibilityRole="button" onPress={() => setForm(state => ({ ...state, useAge: !state.useAge }))} style={styles.inlineLink}>{form.useAge ? "Informar a data de nascimento" : "Informar só a idade"}</Text></Text>)}
      {group("Parentesco", <View style={styles.chips}>{RELATIONS.map(item => chip(item, form.relation === item, () => set("relation")(form.relation === item ? "" : item)))}</View>)}
      {group("Sexo biológico", <View style={styles.seg}>{[["female", "Feminino"], ["male", "Masculino"], ["na", "Não informar"]].map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="button" accessibilityState={{ selected: form.sex === id }} onPress={() => set("sex")(form.sex === id ? "" : id)} style={[styles.segItem, form.sex === id && styles.segOn]}><Text style={[styles.segText, form.sex === id && styles.chipTextOn]}>{label}</Text></TouchableOpacity>)}</View>)}
      {form.sex === "female" && (age == null || (age >= 10 && age <= 55)) ? group(null, toggleRow("baby-carriage", "#C36F7B", "Está grávida", "Muda a forma como a IA orienta.", form.pregnant, set("pregnant"))) : null}
    </>,
    <>
      {group(null, <View style={styles.pair}>
        {editing ? null : <SheetInput style={{ flex: 1 }} label="Peso (kg)" icon="scale-bathroom" value={form.weight} onChangeText={set("weight")} keyboardType="decimal-pad" placeholder="62" />}
        <SheetInput style={{ flex: 1 }} label="Altura (m)" icon="human-male-height" value={form.height} onChangeText={set("height")} keyboardType="decimal-pad" placeholder="1,58" />
      </View>, editing ? "O peso fica em Sinais vitais, junto com as outras medições." : null)}
      {group("Tipo sanguíneo", <View style={styles.chips}>{BLOOD_TYPES.map(type => chip(type, form.bloodType === type, () => set("bloodType")(form.bloodType === type ? "" : type)))}</View>)}
      {group("Precisa de atenção especial?", <View style={styles.chips}>{SPECIAL_NEEDS.map(item => chip(item, form.specialNeeds.includes(item), () => toggle("specialNeeds", item)))}</View>, `Aparece no topo da ficha e no cartão de emergência de ${who}, se você ativar.`)}
    </>,
    <>
      {group("Condições", <>
        <View style={styles.chips}>{RELATIVE_CONDITIONS.map(item => chip(item, form.conditions.includes(item), () => toggle("conditions", item)))}</View>
        <SheetInput label="Outras condições" icon="clipboard-pulse-outline" value={form.otherConditions} onChangeText={set("otherConditions")} placeholder="Separe por vírgula" autoCapitalize="sentences" />
      </>)}
      {editing ? null : group("Alergias", <SheetInput label="Alergias" icon="shield-alert-outline" value={form.allergies} onChangeText={set("allergies")} placeholder="Ex.: dipirona, penicilina" autoCapitalize="sentences" />)}
      {editing ? null : group("Remédios de uso contínuo", <>
        {form.medications.map((medicine, index) => <View key={index} style={[styles.medicine, index > 0 && styles.medicineLine]}>
          <View style={styles.medicineHead}><Text style={styles.toggleTitle}>Remédio {index + 1}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Tirar remédio ${index + 1}`} onPress={() => setForm(state => ({ ...state, medications: state.medications.filter((_, i) => i !== index) }))} style={styles.remove}><MaterialCommunityIcons name="close" size={18} color={colors.textMuted} /></Pressable></View>
          <SheetInput label="Nome" icon="pill" value={medicine.name} onChangeText={setMedicine(index, "name")} placeholder="Ex.: Losartana" autoCapitalize="sentences" />
          <View style={styles.pair}>
            <SheetInput style={{ flex: 1 }} label="Dose" icon="eyedropper-variant" value={medicine.dose} onChangeText={setMedicine(index, "dose")} placeholder="50 mg" />
            <SheetInput style={{ flex: 1.2 }} label="Horários" icon="clock-outline" value={medicine.times} onChangeText={setMedicine(index, "times")} placeholder="08:00, 20:00" />
          </View>
        </View>)}
        {form.medications.length < 10 ? <TouchableOpacity accessibilityRole="button" onPress={() => setForm(state => ({ ...state, medications: [...state.medications, emptyMedicine()] }))} style={styles.addRow}>
          <MaterialCommunityIcons name="plus-circle" size={20} color={colors.primary} /><Text style={styles.inlineLink}>Adicionar remédio</Text>
        </TouchableOpacity> : null}
      </>, `Os horários montam a agenda de remédios de ${who}, como a sua.`)}
      {group("Contato de emergência", <>
        {user?.name ? <TouchableOpacity accessibilityRole="button" onPress={() => setForm(state => ({ ...state, contactName: user.name, contactRelation: "", contactPhone: formatPhone(user.whatsapp) || state.contactPhone }))} style={styles.addRow}>
          <MaterialCommunityIcons name="account-arrow-left-outline" size={20} color={colors.primary} /><Text style={styles.inlineLink}>Usar meus dados</Text>
        </TouchableOpacity> : null}
        <SheetInput label="Nome" icon="account-heart-outline" value={form.contactName} onChangeText={set("contactName")} placeholder="Quem avisar" autoCapitalize="words" />
        <View style={styles.pair}>
          <SheetInput style={{ flex: 1 }} label="Parentesco" icon="account-multiple-outline" value={form.contactRelation} onChangeText={set("contactRelation")} placeholder="Neto, filha…" autoCapitalize="sentences" />
          <SheetInput style={{ flex: 1.3 }} label="Telefone" icon="phone-outline" value={form.contactPhone} onChangeText={set("contactPhone")} keyboardType="phone-pad" placeholder="(31) 98888-0000" />
        </View>
        <SheetInput label="Médico que acompanha (opcional)" icon="stethoscope" value={form.doctor} onChangeText={set("doctor")} placeholder="Ex.: Dra. Helena, cardiologista" autoCapitalize="words" maxLength={80} />
      </>)}
    </>,
    <>
      {editing ? null : group(null, <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: form.consent }} onPress={() => { setErrorMessage(""); set("consent")(!form.consent); }} style={styles.toggleRow}>
        <View style={[styles.box, form.consent && styles.boxOn]}>{form.consent ? <MaterialCommunityIcons name="check" size={18} color="#FFFFFF" /> : null}</View>
        <View style={{ flex: 1 }}><Text style={styles.toggleTitle}>{`${firstName(form.name) || "A pessoa"} sabe e concorda`}</Text><Text style={styles.hint}>A pessoa (ou quem responde por ela) autorizou você a organizar esses dados de saúde no MEDSCAN. Obrigatório.</Text></View>
      </Pressable>)}
      {group(null, <>
        {toggleRow("bell-ring-outline", "#E0883A", `Remédios de ${who} na tela inicial`, "O próximo horário aparece no seu Início, com o nome da pessoa.", form.reminders, set("reminders"))}
        <View style={styles.divider} />
        {toggleRow("card-account-phone-outline", "#C36F7B", `Cartão de emergência de ${who}`, "Alergias, remédios, sangue e contato visíveis por link ou QR, sem login.", form.emergencyCard, set("emergencyCard"))}
        <View style={styles.divider} />
        {toggleRow("stethoscope", "#2FA88C", `Assistente MEDSCAN para ${who}`, "Usa idade, sexo e condições cadastradas nas orientações. Desligado, a IA recebe só o relato.", form.aiProfile, set("aiProfile"))}
      </>, editing ? null : `Você pode editar ou remover ${who} quando quiser em Perfil › Minha família. Remover apaga todos os registros da pessoa.`)}
    </>
  ];

  return <SafeAreaView style={styles.safe} edges={["top", "bottom", "left", "right"]}>
    <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.nav}>
        <CircleButton icon="chevron-left" label={step > 0 ? "Passo anterior" : "Voltar"} onPress={back} colors={colors} size={40} />
        <View style={styles.progress} accessibilityLabel={`Passo ${step + 1} de 4`}>{[0, 1, 2, 3].map(index => <View key={index} style={[styles.progressBar, index <= step && styles.progressOn]} />)}</View>
        <CircleButton icon="close" label="Fechar sem salvar" onPress={close} colors={colors} size={40} />
      </View>
      {loadingCurrent ? <View style={styles.center}><ActivityIndicator color={colors.primary} /></View> : <ScrollView style={styles.safe} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.title}>{titles[0]}{titles[1] ? `\n${titles[1]}` : ""}</Text>
        <Text style={styles.subtitle}>{titles[2]}</Text>
        {steps[step]}
        {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
        <SheetButton title={step === 3 ? (editing ? "Salvar alterações" : `Adicionar ${firstName(form.name) || "familiar"}`) : "Continuar"} icon={step === 3 ? null : "arrow-right"} onPress={next} loading={saving} />
        {step === 1 || step === 2 ? <Pressable accessibilityRole="button" onPress={() => { setErrorMessage(""); setStep(3); }} style={styles.skip}><Text style={styles.inlineLink}>Pular por enquanto</Text></Pressable> : null}
      </ScrollView>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, width: "100%", maxWidth: 560, alignSelf: "center" },
  progress: { flexDirection: "row", gap: 6 },
  progressBar: { height: 5, width: 28, borderRadius: 3, backgroundColor: colors.border },
  progressOn: { backgroundColor: colors.hero },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 14, width: "100%", maxWidth: 560, alignSelf: "center" },
  title: { color: colors.text, fontFamily, fontSize: 30, lineHeight: 34, fontWeight: "800", letterSpacing: -0.6, marginTop: 10 },
  subtitle: { color: colors.textMuted, fontFamily, fontSize: 14.5, lineHeight: 21, marginTop: -6, marginBottom: 4 },
  groupLabel: { color: colors.textMuted, fontFamily, fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4, marginHorizontal: 6 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, gap: 12, ...softShadow },
  note: { color: colors.textMuted, fontFamily, fontSize: 12.5, lineHeight: 18, marginHorizontal: 6 },
  inlineLink: { color: colors.primary, fontFamily, fontSize: 14, fontWeight: "700" },
  pair: { flexDirection: "row", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  chipOn: { backgroundColor: colors.hero, borderColor: colors.hero },
  chipText: { color: colors.text, fontFamily, fontSize: 13.5, fontWeight: "600" },
  chipTextOn: { color: "#FFFFFF" },
  seg: { flexDirection: "row", backgroundColor: colors.background, borderRadius: 14, padding: 3, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 4, borderRadius: 11 },
  segOn: { backgroundColor: colors.hero },
  segText: { color: colors.textMuted, fontFamily, fontSize: 13, fontWeight: "700", textAlign: "center" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggleIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  toggleTitle: { color: colors.text, fontFamily, fontSize: 14.5, fontWeight: "700" },
  hint: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 50 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: "#2FA88C", borderColor: "#2FA88C" },
  medicine: { gap: 10 },
  medicineLine: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  medicineHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  remove: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 },
  error: { color: colors.danger, fontFamily, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}1A`, overflow: "hidden" },
  skip: { alignItems: "center", minHeight: 40, justifyContent: "center", marginTop: -4 }
});
