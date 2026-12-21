import Columns from "../components/Columns";
import React, { useCallback, useState } from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import QrCode from "../components/QrCode";
import EmergencyCardView from "../components/EmergencyCardView";
import { Card, Chips, ErrorText, Field, Footnote, Loading, PrimaryButton, Screen, SectionLabel } from "../components/HealthUi";
import { emergencyUrl } from "../utils/publicLinks";
import { copyOrShare } from "../utils/copyText";
import { writeEmergencyCopy } from "../utils/emergencyCopy";
import { dateTimeLabel } from "../utils/healthDates";
import { displayDate } from "../utils/careRecords";

const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(id => ({ id, label: id }));
const blank = name => ({ enabled: true, fullName: name || "", bloodType: "", allergies: "", conditions: "", medications: "", vaccines: "", notes: "", organDonor: false, contacts: [] });

export default function EmergencyCardScreen({ navigation }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { user, token } = useAuth();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filling, setFilling] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token) { setLoading(false); return undefined; }
    setLoading(true);
    api.get("/emergency-card").then(response => { if (!active) return; setSaved(response.data); setForm(response.data ? { ...blank(), ...response.data } : blank(user?.name)); })
      .catch(() => active && setError("Não foi possível carregar o cartão.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]));

  const set = patch => setForm(current => ({ ...current, ...patch }));
  const setContact = (index, patch) => set({ contacts: form.contacts.map((contact, i) => i === index ? { ...contact, ...patch } : contact) });

  async function fillFromRecord() {
    setFilling(true); setError("");
    try {
      const response = await api.get("/care?personId=self");
      const records = response.data.records || [];
      const allergies = records.filter(item => item.kind === "allergy" && item.status === "active" && !item.archived).map(item => item.reaction ? `${item.name} (${item.reaction})` : item.name);
      const medications = records.filter(item => item.kind === "medication" && item.status === "active" && !item.archived).map(item => `${item.name} ${item.dose || ""}`.trim());
      // Last tetanus shot, the one an emergency team asks about first.
      const tetanus = records.filter(item => item.kind === "vaccine" && item.status === "administered" && !item.archived && item.date && /\bdt\b|dupla adulto|dtpa|tdap|tetano|tétano/i.test(item.name)).map(item => item.date).sort().at(-1);
      const vaccines = tetanus ? `Tétano (dT): última dose em ${displayDate(tetanus)}` : "";
      set({ allergies: allergies.join(", ") || form.allergies, medications: medications.join(", ") || form.medications, vaccines: vaccines || form.vaccines });
      setNotice(allergies.length || medications.length || vaccines ? "Alergias, medicamentos e vacina do tétano copiados do prontuário. Confira antes de salvar." : "Não há alergias, medicamentos ativos ou vacina do tétano no prontuário.");
    } catch (_) { setError("Não foi possível ler o prontuário."); }
    finally { setFilling(false); }
  }
  async function save(rotate = false) {
    setSaving(true); setError(""); setNotice("");
    try {
      const contacts = form.contacts.filter(contact => contact.name.trim() || contact.phone.trim());
      const response = await api.put("/emergency-card", { ...form, contacts, rotate });
      setSaved(response.data); setForm({ ...blank(), ...response.data });
      await writeEmergencyCopy(response.data).catch(() => {});
      setNotice(rotate ? "Novo link gerado. O link e o QR antigos pararam de funcionar." : response.data.enabled ? "Cartão salvo. Ele abre sem login pelo link, pelo QR e na tela inicial deste aparelho." : "Cartão salvo e desativado.");
    } catch (failure) { setError(failure.response?.data?.message || "Não foi possível salvar. Tente de novo."); }
    finally { setSaving(false); }
  }

  if (!token) return <Screen navigation={navigation} title="Cartão de emergência" tab="Profile"><Card><Text style={styles.muted}>Entre na sua conta para criar o cartão.</Text></Card></Screen>;
  const url = saved?.enabled && saved.publicId ? emergencyUrl(saved.publicId) : null;

  return <Screen navigation={navigation} title="Cartão de emergência" subtitle="Abre sem login, para quem for te socorrer" tab="Profile" onBack={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Profile")}>
    {loading || !form ? <Loading /> : <Columns ratio={1} left={<>
      <EmergencyCardView card={form} interactive={false} />
      <ErrorText>{error}</ErrorText>
      {notice ? <Text accessibilityRole="alert" style={styles.success}>{notice}</Text> : null}

      {url ? <Card style={{ gap: 12, alignItems: "center" }}>
        <QrCode value={url} size={180} />
        <Text style={[styles.muted, { textAlign: "center" }]}>Salve este QR como foto na tela de bloqueio, imprima para a carteira ou use o link. Aberto {saved.accessCount || 0} {saved.accessCount === 1 ? "vez" : "vezes"}{saved.lastAccessAt ? `, último em ${dateTimeLabel(saved.lastAccessAt)}` : ""}.</Text>
        <View style={{ flexDirection: "row", gap: 10, alignSelf: "stretch" }}>
          <View style={{ flex: 1 }}><PrimaryButton title="Copiar link" icon="content-copy" variant="soft" onPress={() => copyOrShare(url, "Cartão de emergência").then(result => result === "copied" && setNotice("Link copiado.")).catch(() => {})} /></View>
          <View style={{ flex: 1 }}><PrimaryButton title="Ver como fica" icon="eye-outline" variant="soft" onPress={() => navigation.navigate("EmergencyPublic", { id: saved.publicId })} /></View>
        </View>
        <TouchableOpacity accessibilityRole="button" onPress={() => save(true)} disabled={saving}><Text style={styles.link}>Gerar novo link (o atual deixa de funcionar)</Text></TouchableOpacity>
      </Card> : null}

      <Card style={styles.switchRow}>
        <View style={{ flex: 1, gap: 2 }}><Text style={styles.rowTitle}>Disponível sem login</Text><Text style={styles.muted}>Qualquer pessoa com o link ou o QR vê apenas o que está neste cartão.</Text></View>
        <Switch accessibilityLabel="Disponível sem login" value={form.enabled} onValueChange={enabled => set({ enabled })} trackColor={{ false: colors.switchOff, true: colors.primary }} thumbColor="#FFFFFF" />
      </Card>

      </>} right={<>
      <SectionLabel action={<TouchableOpacity accessibilityRole="button" onPress={fillFromRecord} disabled={filling}><Text style={styles.link}>{filling ? "Lendo…" : "Preencher com o prontuário"}</Text></TouchableOpacity>}>DADOS DO CARTÃO</SectionLabel>
      <Card style={{ gap: 16 }}>
        <Field label="Nome" value={form.fullName} onChangeText={fullName => set({ fullName })} placeholder="Como devem te chamar" maxLength={120} />
        <View style={{ gap: 8 }}><Text style={styles.fieldLabel}>Tipo sanguíneo</Text><Chips options={BLOOD} value={form.bloodType} onChange={bloodType => set({ bloodType })} color="#C62828" /></View>
        <Field label="Alergias" value={form.allergies} onChangeText={allergies => set({ allergies })} placeholder="Ex.: Dipirona, penicilina, frutos do mar" multiline maxLength={600} />
        <Field label="Condições de saúde" value={form.conditions} onChangeText={conditions => set({ conditions })} placeholder="Ex.: Diabetes tipo 1, asma, epilepsia" multiline maxLength={600} />
        <Field label="Medicamentos em uso" value={form.medications} onChangeText={medications => set({ medications })} placeholder="Ex.: Insulina, anticoagulante" multiline maxLength={600} />
        <Field label="Vacinas importantes" value={form.vaccines || ""} onChangeText={vaccines => set({ vaccines })} placeholder="Ex.: Tétano (dT): última dose em 10/03/2022" multiline maxLength={300} />
        <Field label="Observações" value={form.notes} onChangeText={notes => set({ notes })} placeholder="Ex.: Uso marca-passo. Plano de saúde X." multiline maxLength={600} />
        <View style={styles.switchInline}><Text style={[styles.rowTitle, { flex: 1 }]}>Sou doador(a) de órgãos</Text><Switch accessibilityLabel="Doador de órgãos" value={form.organDonor} onValueChange={organDonor => set({ organDonor })} trackColor={{ false: colors.switchOff, true: colors.primary }} thumbColor="#FFFFFF" /></View>
      </Card>

      <SectionLabel>CONTATOS DE EMERGÊNCIA</SectionLabel>
      <Card style={{ gap: 14 }}>
        {form.contacts.map((contact, index) => <View key={index} style={styles.contact}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field style={{ flex: 1.3 }} label="Nome" value={contact.name} onChangeText={name => setContact(index, { name })} maxLength={80} />
            <Field style={{ flex: 1 }} label="Relação" value={contact.relation} onChangeText={relation => setContact(index, { relation })} placeholder="Mãe, amigo…" maxLength={40} />
          </View>
          <Field label="Telefone com DDD" value={contact.phone} onChangeText={phone => setContact(index, { phone })} placeholder="(31) 99999-0000" keyboardType="phone-pad" maxLength={25} />
          <TouchableOpacity accessibilityRole="button" onPress={() => set({ contacts: form.contacts.filter((_, i) => i !== index) })}><Text style={[styles.link, { color: colors.danger }]}>Remover contato</Text></TouchableOpacity>
        </View>)}
        {form.contacts.length < 3 ? <PrimaryButton title="Adicionar contato" icon="account-plus-outline" variant="soft" onPress={() => set({ contacts: [...form.contacts, { name: "", relation: "", phone: "" }] })} /> : null}
      </Card>

      <PrimaryButton title="Salvar cartão" icon="content-save-outline" loading={saving} onPress={() => save(false)} />
      <Footnote>Coloque só o que ajuda num socorro. O cartão não mostra seu prontuário, exames ou relatos.</Footnote>
    </>} />}
  </Screen>;
}

const createStyles = colors => StyleSheet.create({
  muted: { fontFamily, fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  success: { fontFamily, fontSize: 14, color: colors.successText, textAlign: "center" },
  link: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  fieldLabel: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.text },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchInline: { flexDirection: "row", alignItems: "center", gap: 12 },
  contact: { gap: 10, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.border }
});
