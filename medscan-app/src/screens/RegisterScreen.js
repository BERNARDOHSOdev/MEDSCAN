import React, { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AuthSheet, { SheetButton, SheetInput } from "../components/AuthSheet";
import { switchColors } from "../components/IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import api from "../api/client";
import { fontFamily } from "../constants/theme";
import { BLOOD_TYPES, CONDITIONS, accountPayload, emptyForm, followUpRequests, maskDate, validateStep } from "../utils/registerForm";

const STEPS = [
  { title: "Crie", accent: "sua conta.", subtitle: "Leva um minuto. Depois você completa seu perfil de saúde." },
  { title: "Conte um pouco", accent: "sobre você.", subtitle: "Ajuda a IA e o seu médico a entender seus números." },
  { title: "Sua", accent: "saúde.", subtitle: "Toque no que se aplica. Dá para mudar tudo depois no prontuário." },
  { title: "Seus dados,", accent: "suas regras.", subtitle: "Você decide o que a IA e outras pessoas podem ver." }
];

export default function RegisterScreen({ navigation }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { register, loading } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [errorMessage, setErrorMessage] = useState("");
  const set = field => value => setForm(current => ({ ...current, [field]: value }));
  const toggle = (field, item) => setForm(current => ({ ...current, [field]: current[field].includes(item) ? current[field].filter(x => x !== item) : [...current[field], item] }));

  function next() {
    const problem = validateStep(step, form);
    if (problem) { setErrorMessage(problem); return; }
    setErrorMessage("");
    if (step < 3) setStep(step + 1); else finish();
  }
  function back() { setErrorMessage(""); if (step > 0) setStep(step - 1); else navigation.navigate("Welcome"); }

  async function finish() {
    if (loading) return;
    try {
      const payload = accountPayload(form);
      await register(payload.name, payload.email, null, payload.password, payload.whatsapp, { birthDate: payload.birthDate, sex: payload.sex, heightCm: payload.heightCm, pregnant: payload.pregnant });
      // The account exists now. Health details are best effort: a failure here
      // never undoes the sign-up, the person can fill them in later.
      await Promise.allSettled(followUpRequests(form).map(request => api.request({ method: request.method, url: request.url, data: request.data })));
      navigation.reset({ index: 0, routes: [{ name: "Home" }] });
    } catch (error) {
      setErrorMessage(error.message || "Não foi possível conectar. Tente novamente.");
    }
  }

  const copy = STEPS[step];
  const chip = (label, on, onPress) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}><Text style={[styles.chipText, on && { color: "#FFFFFF" }]}>{label}</Text></TouchableOpacity>;
  const toggleRow = (icon, color, title, text, value, onChange) => <View key={title} style={styles.toggleRow}>
    <View style={[styles.toggleIcon, { backgroundColor: `${color}26` }]}><MaterialCommunityIcons name={icon} size={19} color={color} /></View>
    <View style={{ flex: 1 }}><Text style={styles.toggleTitle}>{title}</Text><Text style={styles.hint}>{text}</Text></View>
    <Switch accessibilityLabel={title} value={value} onValueChange={onChange} {...switchColors(colors)} />
  </View>;

  const progress = <View style={styles.progress} accessibilityLabel={`Passo ${step + 1} de 4`}>{[0, 1, 2, 3].map(index => <View key={index} style={[styles.progressBar, index <= step && styles.progressOn]} />)}</View>;

  return (
    <AuthSheet title={copy.title} accent={copy.accent} subtitle={copy.subtitle} navigation={navigation} back onBack={back} header={progress}
      footer={step === 0 ? <View style={styles.linkRow}><Text style={styles.hintCenter}>Já tem uma conta?</Text><Pressable accessibilityRole="button" onPress={() => navigation.navigate("Login")} style={styles.linkButton}><Text style={styles.link}>Entrar</Text></Pressable></View> : null}>
      {step === 0 ? <>
        <SheetInput label="Nome" icon="account-outline" value={form.name} onChangeText={set("name")} placeholder="Seu nome" autoCapitalize="words" autoComplete="name" editable={!loading} />
        <SheetInput label="E-mail" icon="email-outline" value={form.email} onChangeText={set("email")} keyboardType="email-address" autoComplete="email" placeholder="seuemail@exemplo.com" editable={!loading} />
        <SheetInput label="WhatsApp (opcional)" icon="whatsapp" value={form.whatsapp} onChangeText={set("whatsapp")} keyboardType="phone-pad" autoComplete="tel" placeholder="(31) 99999-9999" editable={!loading} />
        <SheetInput label="Senha" icon="lock-outline" value={form.password} onChangeText={set("password")} secureTextEntry autoComplete="new-password" placeholder="Crie uma senha" editable={!loading} />
        <Text style={styles.hint}>Mínimo de 8 caracteres, com letra maiúscula, minúscula e número.</Text>
        <SheetInput label="Confirmar senha" icon="lock-check-outline" value={form.confirmPassword} onChangeText={set("confirmPassword")} secureTextEntry autoComplete="new-password" placeholder="Repita a senha" editable={!loading} />
      </> : null}
      {step === 1 ? <>
        <SheetInput label="Data de nascimento" icon="cake-variant-outline" value={form.birthDate} onChangeText={text => set("birthDate")(maskDate(text))} keyboardType="number-pad" placeholder="dd/mm/aaaa" maxLength={10} />
        <View style={{ gap: 6 }}><Text style={styles.label}>Sexo biológico (opcional)</Text>
          <View style={styles.seg}>{[["female", "Feminino"], ["male", "Masculino"], ["na", "Prefiro não dizer"]].map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="button" accessibilityState={{ selected: form.sex === id }} onPress={() => set("sex")(form.sex === id ? "" : id)} style={[styles.segItem, form.sex === id && styles.segOn]}><Text style={[styles.segText, form.sex === id && { color: "#FFFFFF" }]}>{label}</Text></TouchableOpacity>)}</View>
        </View>
        {form.sex === "female" ? toggleRow("baby-carriage", "#C36F7B", "Estou grávida", "Muda a forma como a IA orienta.", form.pregnant, set("pregnant")) : null}
        <View style={styles.pair}>
          <SheetInput style={{ flex: 1 }} label="Peso (kg)" icon="scale-bathroom" value={form.weight} onChangeText={set("weight")} keyboardType="decimal-pad" placeholder="71,6" />
          <SheetInput style={{ flex: 1 }} label="Altura (m)" icon="human-male-height" value={form.height} onChangeText={set("height")} keyboardType="decimal-pad" placeholder="1,68" />
        </View>
        <View style={{ gap: 6 }}><Text style={styles.label}>Tipo sanguíneo (opcional)</Text><View style={styles.chips}>{BLOOD_TYPES.map(type => chip(type, form.bloodType === type, () => set("bloodType")(form.bloodType === type ? "" : type)))}</View></View>
      </> : null}
      {step === 2 ? <>
        <View style={{ gap: 6 }}><Text style={styles.label}>Condições</Text><View style={styles.chips}>{CONDITIONS.map(item => chip(item, form.conditions.includes(item), () => toggle("conditions", item)))}</View></View>
        <SheetInput label="Outras condições" icon="clipboard-pulse-outline" value={form.otherConditions} onChangeText={set("otherConditions")} placeholder="Separe por vírgula" autoCapitalize="sentences" />
        <SheetInput label="Alergias" icon="shield-alert-outline" value={form.allergies} onChangeText={set("allergies")} placeholder="Ex.: dipirona, penicilina" autoCapitalize="sentences" />
        <SheetInput label="Medicamentos de uso contínuo" icon="pill" value={form.medications} onChangeText={set("medications")} placeholder="Ex.: Losartana 50 mg" autoCapitalize="sentences" />
        <Text style={styles.label}>Contato de emergência</Text>
        <SheetInput label="Nome" icon="account-heart-outline" value={form.contactName} onChangeText={set("contactName")} placeholder="Quem avisar" autoCapitalize="words" />
        <View style={styles.pair}>
          <SheetInput style={{ flex: 1 }} label="Parentesco" icon="account-multiple-outline" value={form.contactRelation} onChangeText={set("contactRelation")} placeholder="Pai, mãe…" autoCapitalize="sentences" />
          <SheetInput style={{ flex: 1.3 }} label="Telefone" icon="phone-outline" value={form.contactPhone} onChangeText={set("contactPhone")} keyboardType="phone-pad" placeholder="(31) 98888-0000" />
        </View>
      </> : null}
      {step === 3 ? <>
        {toggleRow("creation", "#2E987E", "Orientação por IA", "Seus relatos são enviados a um serviço de IA para gerar a orientação. Você pode retirar quando quiser em Perfil.", form.aiConsent, set("aiConsent"))}
        {toggleRow("card-account-phone-outline", "#C36F7B", "Cartão de emergência público", "Alergias, tipo sanguíneo e contato ficam visíveis, sem login, para quem tiver seu link ou QR.", form.emergencyCard, set("emergencyCard"))}
        <Text style={styles.hint}>Ao criar a conta você aceita usar o MEDSCAN como organizador de saúde. As orientações da IA não são diagnóstico. Você pode exportar ou apagar seus dados quando quiser.</Text>
      </> : null}
      {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
      {loading ? <Text style={styles.hint}>Conectando com segurança. O primeiro acesso pode levar até um minuto.</Text> : null}
      <SheetButton title={step === 3 ? "Criar minha conta" : "Continuar"} icon={step === 3 ? null : "arrow-right"} onPress={next} loading={loading} />
      {step === 2 ? <Pressable accessibilityRole="button" onPress={() => { setErrorMessage(""); setStep(3); }} style={styles.skip}><Text style={styles.link}>Pular por enquanto</Text></Pressable> : null}
    </AuthSheet>
  );
}

const createStyles = colors => StyleSheet.create({
  progress: { flexDirection: "row", gap: 6, marginBottom: 18 },
  progressBar: { height: 5, width: 30, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.3)" },
  progressOn: { backgroundColor: "#8EF0D2" },
  label: { color: colors.textMuted, fontFamily, fontSize: 12.5, fontWeight: "700" },
  pair: { flexDirection: "row", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  chipOn: { backgroundColor: colors.hero, borderColor: colors.hero },
  chipText: { color: colors.text, fontFamily, fontSize: 13.5, fontWeight: "600" },
  seg: { flexDirection: "row", backgroundColor: colors.background, borderRadius: 14, padding: 3, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 4, borderRadius: 11 },
  segOn: { backgroundColor: colors.hero },
  segText: { color: colors.textMuted, fontFamily, fontSize: 13, fontWeight: "700", textAlign: "center" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggleIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  toggleTitle: { color: colors.text, fontFamily, fontSize: 14.5, fontWeight: "700" },
  hint: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  hintCenter: { fontFamily, fontSize: 14, color: colors.textMuted },
  error: { color: colors.danger, fontFamily, fontSize: 13, lineHeight: 20, padding: 12, borderRadius: 14, backgroundColor: `${colors.danger}1A`, overflow: "hidden" },
  skip: { alignItems: "center", minHeight: 40, justifyContent: "center", marginTop: -4 },
  linkRow: { flexDirection: "row", alignItems: "center", columnGap: 4 },
  linkButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  link: { color: colors.primary, fontWeight: "700", fontFamily, fontSize: 14 }
});
