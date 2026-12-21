import React, { useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { displayDate, localDate } from "../utils/careRecords";
import { CALENDAR_DISCLAIMER, CALENDAR_URL, vaccineCalendar, vaccineOverview } from "../utils/vaccination";
import { vaccineCardHtml } from "../utils/vaccineCardHtml";
import { printSummary } from "../utils/printSummary";
import Columns from "./Columns";
import { ErrorText, Pill, PrimaryButton, toneColor } from "./HealthUi";

const CALENDAR_LABELS = { complete: "Completa", ok: "Em dia", soon: "Reforço perto", late: "Reforço atrasado", partial: "Incompleta", missing: "Não registrada", done: "Registrada" };
const REASONS = {
  "unknown-age": "Informe a idade no seu perfil para ver as sugestões do calendário nacional.",
  child: "Para crianças, o calendário depende da data de nascimento. Consulte o calendário oficial e a caderneta da criança.",
  senior: "Acima de 59 anos, as vacinas dependem de grupo de risco e campanhas. Consulte o calendário oficial e o posto de saúde."
};

export default function VaccinationOverview({ records, unavailable = false, age, personName = "", onRegister, onOpen }) {
  const { colors, styles } = useAppTheme(createStyles);
  const [printing, setPrinting] = useState(false), [printError, setPrintError] = useState("");
  const today = localDate();
  const { received, pending, late, attention } = vaccineOverview(records, today);
  const calendar = vaccineCalendar(Number.isInteger(age) ? age : null, records, today);
  async function print() {
    setPrinting(true); setPrintError("");
    try { await printSummary(vaccineCardHtml({ personName, age, records, today })); }
    catch (failure) { setPrintError(failure.message || "Não foi possível abrir a impressão."); }
    finally { setPrinting(false); }
  }
  return <View style={styles.section}>
    <Columns ratio={1.2} left={<>
    <LinearGradient colors={[colors.hero, colors.heroHalo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.wallet}>
      <View style={styles.walletTop}><View style={{ flex: 1, gap: 8 }}><Text style={styles.overline}>CARTEIRA PESSOAL</Text><Text style={styles.title}>Seu histórico de proteção.</Text></View><MaterialCommunityIcons name="shield-check-outline" size={44} color="#B8F1DE" /></View>
      <View style={styles.stats}>
        <View style={styles.stat}><Text style={styles.number}>{unavailable ? "—" : received}</Text><Text style={styles.statLabel}>doses registradas</Text></View><View style={styles.divider} />
        <View style={styles.stat}><Text style={styles.number}>{unavailable ? "—" : pending.length}</Text><Text style={styles.statLabel}>próximas datas</Text></View>
        {late.length ? <><View style={styles.divider} /><View style={styles.stat}><Text style={styles.number}>{late.length}</Text><Text style={styles.statLabel}>{late.length === 1 ? "atrasada" : "atrasadas"}</Text></View></> : null}
      </View>
      {!unavailable && attention ? <TouchableOpacity accessibilityRole="button" onPress={() => onOpen?.(attention.record)} style={styles.attention}>
        <MaterialCommunityIcons name={attention.status.id === "late" ? "alert-circle-outline" : "calendar-clock"} size={22} color={attention.status.id === "late" ? "#B42318" : "#88552C"} />
        <View style={{ flex: 1 }}><Text style={styles.attentionTitle}>{attention.record.name}</Text><Text style={styles.attentionText}>{attention.status.label} · {displayDate(attention.status.due)}</Text></View>
        <MaterialCommunityIcons name="chevron-right" size={20} color="#5E716B" />
      </TouchableOpacity> : null}
      <Text style={styles.walletNote}>Seus registros pessoais. A carteira oficial fica no Meu SUS Digital.</Text>
    </LinearGradient>

    <View style={styles.card}>
      <View style={styles.row}><MaterialCommunityIcons name="calendar-clock" size={22} color={colors.primary} /><Text style={styles.heading}>Próximas doses</Text></View>
      {unavailable ? <Text style={styles.note}>Carregue seus registros para consultar as próximas datas.</Text> : pending.length ? pending.map(({ record, status }) => <TouchableOpacity accessibilityRole="button" key={record._id} onPress={() => onOpen?.(record)} style={styles.dose}>
        <View style={[styles.date, { backgroundColor: `${toneColor(status.tone, colors)}1F` }]}><Text style={[styles.day, { color: toneColor(status.tone, colors) }]}>{displayDate(status.due).slice(0, 2)}</Text><Text style={[styles.month, { color: toneColor(status.tone, colors) }]}>{displayDate(status.due).slice(3, 5)}/{displayDate(status.due).slice(8)}</Text></View>
        <View style={{ flex: 1, gap: 5 }}><Text style={styles.heading}>{record.name}{record.dose ? ` · ${record.dose}` : ""}</Text><Text style={styles.note}>{record.location || "Local não informado"}</Text><Pill label={status.label} color={toneColor(status.tone, colors)} /></View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
      </TouchableOpacity>) : <View style={styles.empty}><MaterialCommunityIcons name="calendar-blank-outline" size={32} color={colors.textMuted} /><Text style={[styles.note, { flex: 1 }]}>Nenhuma próxima dose registrada.{"\n"}Adicione a data que consta na sua carteira.</Text></View>}
    </View>

    {!unavailable ? <View style={styles.card}>
      <View style={styles.row}><MaterialCommunityIcons name="clipboard-check-outline" size={22} color={colors.primary} /><Text style={styles.heading}>Sugestões para a sua idade</Text></View>
      {!calendar.covered ? <><Text style={styles.note}>{REASONS[calendar.reason]}</Text><TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(CALENDAR_URL)}><Text style={styles.link}>Abrir calendário oficial</Text></TouchableOpacity></> : <>
        {calendar.items.map(item => <View key={item.key} style={styles.suggestion}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.suggestName}>{item.name}</Text>
            <Text style={styles.note}>{item.note}</Text>
            <Text style={styles.note}>{item.detail}</Text>
            <Pill label={CALENDAR_LABELS[item.status]} color={toneColor(item.tone, colors)} />
          </View>
          {["missing", "partial", "late", "soon"].includes(item.status) && onRegister ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Registrar ${item.formName}`} onPress={() => onRegister({ name: item.formName })} style={styles.register}><MaterialCommunityIcons name="plus" size={16} color={colors.primary} /><Text style={styles.registerText}>Registrar</Text></TouchableOpacity> : null}
        </View>)}
        <Text style={styles.note}>{CALENDAR_DISCLAIMER}</Text>
      </>}
    </View> : null}

    </>} right={<>
    {!unavailable && received ? <><PrimaryButton title="Carteira em PDF" icon="file-pdf-box" variant="soft" loading={printing} onPress={print} /><ErrorText>{printError}</ErrorText></> : null}

    <View style={styles.card}>
      <Text style={styles.heading}>Acessos úteis</Text>
      {[
        ["cellphone", "Meu SUS Digital", "Consulte sua carteira oficial", "https://www.gov.br/saude/pt-br/composicao/seidigi/meususdigital"],
        ["calendar-month-outline", "Calendário nacional", "Informações do Ministério da Saúde", CALENDAR_URL],
        ["map-marker-outline", "Vacinação em Contagem", "Informações nos canais da Prefeitura", "https://portal.contagem.mg.gov.br/imunizacao"]
      ].map(([icon, title, subtitle, url]) => <TouchableOpacity key={title} accessibilityRole="link" accessibilityLabel={title} onPress={() => Linking.openURL(url)} style={styles.resource}>
        <View style={styles.resourceIcon}><MaterialCommunityIcons name={icon} size={22} color={colors.primary} /></View><View style={{ flex: 1, gap: 4 }}><Text style={styles.resourceTitle}>{title}</Text><Text style={styles.note}>{subtitle}</Text></View><MaterialCommunityIcons name="arrow-top-right" size={20} color={colors.textMuted} />
      </TouchableOpacity>)}
    </View>
    </>} />
  </View>;
}
const createStyles = colors => StyleSheet.create({
  section: { gap: 16 }, wallet: { borderRadius: 24, padding: 22, gap: 20 }, walletTop: { flexDirection: "row", gap: 20, alignItems: "center" }, overline: { fontFamily, fontSize: 10, letterSpacing: 2, color: "#B8F1DE", fontWeight: "700" }, title: { fontFamily, fontSize: 25, lineHeight: 32, fontWeight: "700", color: "white" },
  stats: { flexDirection: "row", gap: 18, alignItems: "center" }, stat: { flex: 1, gap: 6 }, number: { fontFamily, fontSize: 32, color: "white", fontWeight: "700" }, statLabel: { fontFamily, fontSize: 12, color: "#D6F1E7" }, divider: { height: 44, width: 1, backgroundColor: "rgba(255,255,255,0.2)" }, walletNote: { fontFamily, fontSize: 11, lineHeight: 18, color: "#D6F1E7" },
  attention: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "rgba(255,255,255,0.96)", borderRadius: 18, padding: 12 }, attentionTitle: { fontFamily, fontSize: 15, fontWeight: "700", color: "#173D36" }, attentionText: { fontFamily, fontSize: 13, color: "#5E716B" },
  card: { padding: 18, gap: 14, borderRadius: 22, backgroundColor: colors.surface }, row: { flexDirection: "row", gap: 10, alignItems: "center" }, heading: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text }, note: { fontFamily, fontSize: 13, lineHeight: 20, color: colors.textMuted }, empty: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 12 },
  link: { fontFamily, fontSize: 14, fontWeight: "700", color: colors.primary },
  dose: { flexDirection: "row", gap: 14, alignItems: "center", paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border }, date: { minWidth: 66, padding: 10, borderRadius: 14, alignItems: "center", gap: 2 }, day: { fontFamily, fontSize: 23, fontWeight: "700" }, month: { fontFamily, fontSize: 10, fontWeight: "700" },
  suggestion: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border }, suggestName: { fontFamily, fontSize: 15, fontWeight: "700", color: colors.text },
  register: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.primaryLight }, registerText: { fontFamily, fontSize: 13, fontWeight: "700", color: colors.primary },
  resource: { flexDirection: "row", gap: 12, alignItems: "center", paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border }, resourceIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" }, resourceTitle: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text }
});
