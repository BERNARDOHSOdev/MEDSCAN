// IMC with the right range for each person: adult, 60 or more, 5 to 19 years
// and pregnancy, next to waist, blood pressure and glucose.
import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import BodyForm from "../components/BodyForm";
import BottomTab from "../components/BottomTab";
import Columns from "../components/Columns";
import VitalRecordModal from "../components/VitalRecordModal";
import { BMI_ICON, BmiChart, BmiScale, GainChart, bmiColors, gainLabel } from "../components/BmiParts";
import { CircleButton, HeroBackground, PALETTE, PageHeader, RoundIcon, heroShadow, softShadow } from "../components/IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import api from "../api/client";
import { useDesktop, desktopPage, desktopWide } from "../utils/responsive";
import { formatVital, vitalHistory, vitalType } from "../utils/vitalTypes";
import { measuredAgo } from "../utils/homeOverview";
import { ageFromBirthDate } from "../utils/relativeForm";
import { adultLabel, bandOf, bmiBands, bmiHistory, bmiPerson, bmiScale, bmiStage, comma, gainSentence, inPeriod, okRange, oneDecimal, pregnancyGain, readingSentence, trendSentence, waistCheck } from "../utils/bmi";

const PERIODS = [["3 meses", 91], ["6 meses", 182], ["1 ano", 365], ["Tudo", 0]];
const firstName = name => String(name || "").trim().split(/\s+/)[0] || "";

export default function BmiScreen({ navigation, route }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const pal = isDark ? PALETTE.dark : PALETTE.light, tone = bmiColors(isDark);
  const desktop = useDesktop();
  const { user, token } = useAuth();
  const personId = route.params?.personId || "self";
  const [people, setPeople] = useState(null);
  const [vitals, setVitals] = useState({ personId: null, records: [] });
  const [error, setError] = useState("");
  const [period, setPeriod] = useState(null);
  const peopleRow = useRef(null);
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState(null);
  const [revision, setRevision] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!token || !user) return undefined;
    setError("");
    Promise.all([api.get("/profile"), api.get(`/monitoring/history?personId=${encodeURIComponent(personId)}`)]).then(([profile, history]) => {
      if (!active) return;
      const relatives = (profile.data.profile?.relatives || []).map(item => ({ ...item, age: item.birthDate ? ageFromBirthDate(item.birthDate) : item.age ?? null }));
      setPeople([bmiPerson(profile.data.user), ...relatives]);
      setVitals({ personId, records: Array.isArray(history.data.records) ? history.data.records : [] });
    }).catch(() => { if (active) setError("Não foi possível carregar os dados. Tente de novo."); });
    return () => { active = false; };
  }, [token, user, personId, revision]));

  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Vitals", { personId });
  const person = people?.find(item => item.id === personId);
  const ready = person && vitals.personId === personId;
  const pick = id => { setEditing(false); setPeriod(null); navigation.setParams({ personId: id }); };
  const saved = data => { setEditing(false); setPeople(list => list.map(item => item.id === personId ? { ...item, ...data, id: item.id } : item)); };
  const records = ready ? vitals.records : [];
  const latestOf = id => vitalHistory(records, vitalType(id))[0];

  const page = children => <SafeAreaView style={[styles.safe, desktop && desktopPage]} edges={["top", "left", "right"]}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, desktop && desktopWide]}>
      {desktop ? null : <View style={styles.topbar}><CircleButton icon="arrow-left" label="Voltar" onPress={back} colors={colors} /></View>}
      <PageHeader eyebrow="Sinais vitais" title="IMC" colors={colors} desktop={desktop} onBack={back} />
      {people?.length > 1 ? <ScrollView ref={peopleRow} horizontal showsHorizontalScrollIndicator={false} style={styles.peopleRow} contentContainerStyle={styles.people}>
        {people.map(item => { const on = item.id === personId; return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: on }} onLayout={event => { if (on && event.nativeEvent.layout.x > 200) peopleRow.current?.scrollTo({ x: event.nativeEvent.layout.x - 120, animated: false }); }} onPress={() => pick(item.id)} style={[styles.person, on && { backgroundColor: colors.primary }]}>
          <Text style={[styles.personName, on && { color: colors.surface }]} numberOfLines={1}>{item.id === "self" ? "Você" : firstName(item.name)}</Text>
          <Text style={[styles.personSub, on && { color: colors.surface }]} numberOfLines={1}>{item.pregnant && item.sex === "female" ? "Gestante" : item.age != null ? `${item.age} ${item.age === 1 ? "ano" : "anos"}` : "Sem idade"}</Text>
        </TouchableOpacity>; })}
      </ScrollView> : null}
      {children}
    </ScrollView>
    <BottomTab navigation={navigation} active="Monitoring" />
    <VitalRecordModal type={recording} visible={Boolean(recording)} personId={personId} personName={personId === "self" ? "" : person?.name} start={recording ? latestOf(recording.id)?.value : null}
      onClose={() => setRecording(null)} onSaved={() => { setRecording(null); setRevision(value => value + 1); }} />
  </SafeAreaView>;

  if (!token) return page(<TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} style={[styles.card, styles.login]}>
    <RoundIcon name="account-lock-outline" color={colors.primary} size={42} iconSize={20} /><Text style={styles.loginText}>Entre na sua conta para calcular o IMC</Text><MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
  </TouchableOpacity>);
  if (error) return page(<View style={styles.card}><Text accessibilityRole="alert" style={styles.body}>{error}</Text><Button title="Tentar de novo" icon="refresh" onPress={() => setRevision(value => value + 1)} styles={styles} colors={colors} /></View>);
  if (people && !person) return page(<View style={styles.card}><Text style={styles.body}>Este familiar não está mais na sua conta.</Text></View>);
  if (!ready) return page(<ActivityIndicator color={colors.primary} style={{ paddingVertical: 60 }} />);

  const stage = bmiStage(person), self = personId === "self", name = firstName(person.name);
  const weight = latestOf("weight");
  const recordWeight = <Button title="Registrar peso" icon="plus" onPress={() => setRecording(vitalType("weight"))} styles={styles} colors={colors} />;
  const edit = <TouchableOpacity accessibilityRole="button" onPress={() => setEditing(true)} style={styles.edit}><MaterialCommunityIcons name="pencil-outline" size={16} color={colors.primary} /><Text style={styles.editText}>{person.sex === "female" && !(stage.age < 10) ? "Corrigir altura, idade ou gravidez" : "Corrigir altura ou idade"}</Text></TouchableOpacity>;
  const note = <Text style={styles.footnote}>O IMC é uma triagem e não faz diagnóstico. Leve as dúvidas para um profissional de saúde.</Text>;

  if (editing) return page(<View style={styles.card}><Text style={styles.title}>{self ? "Seus dados" : `Dados de ${name}`}</Text><View style={{ height: 14 }} /><BodyForm key={personId} person={person} onSaved={saved} onCancel={() => setEditing(false)} /></View>);

  if (stage.kind === "toddler") return page(<><View style={styles.card}>
    <RoundIcon name="baby-face-outline" color={tone.tint} size={48} iconSize={25} />
    <Text style={[styles.title, { marginTop: 12 }]}>Até os 5 anos, o caminho é outro</Text>
    <Text style={styles.body}>Nessa idade, peso e altura são acompanhados pelas curvas da Caderneta da Criança, com o pediatra ou o posto de saúde. O MEDSCAN calcula o IMC a partir dos 5 anos.</Text>
  </View>{edit}</>);

  if (stage.missing.some(item => item !== "birthDate" || stage.kind === "child")) {
    const height = stage.missing.includes("height"), again = height && person.heightCm;
    const heading = stage.kind === "pregnant" ? "Na gravidez, a conta é outra" : again ? `Meça a altura de ${self ? "novo" : `${name} de novo`}` : stage.missing.length === 1 && height ? "Falta só a altura" : "Faltam alguns dados";
    const why = stage.kind === "pregnant" ? "O IMC dá lugar ao ganho de peso esperado em cada fase, a partir do peso de antes da gravidez."
      : again ? "Criança e adolescente crescem rápido, então o IMC usa uma altura medida nos últimos 6 meses."
      : stage.kind === "child" ? "Dos 5 aos 19 anos, a faixa certa depende da idade, do sexo biológico e da altura."
      : weight ? `O último peso é ${formatVital(weight.value, vitalType("weight"))} kg. Com a altura, o MEDSCAN calcula o IMC dos pesos já registrados.` : "Com a altura e o peso, o MEDSCAN calcula o IMC na faixa certa para a idade.";
    return page(<><View style={styles.card}>
      <RoundIcon name={stage.kind === "pregnant" ? "human-pregnant" : BMI_ICON} color={tone.tint} size={48} iconSize={25} />
      <Text style={[styles.title, { marginTop: 12 }]}>{heading}</Text><Text style={[styles.body, { marginBottom: 14 }]}>{why}</Text>
      <BodyForm key={`${personId}${stage.kind}${stage.missing.join()}`} person={person} only={stage.missing} onSaved={saved} />
    </View>{note}</>);
  }

  if (stage.kind === "pregnant") {
    const gain = pregnancyGain(person, records), sentence = gainSentence(gain);
    return page(<><Columns left={<>
      <View style={[styles.hero, heroShadow]}><HeroBackground pal={pal} />
        <Text style={styles.heroLabel}>Ganho de peso na gravidez</Text>
        <View style={styles.heroRow}><Text style={styles.heroValue}>{gain.latest ? gainLabel(gain.latest.gain) : "—"}<Text style={styles.heroUnit}> kg</Text></Text><View style={styles.tag}><Text style={styles.tagText}>{`${gain.weeks} ${gain.weeks === 1 ? "semana" : "semanas"}`}</Text></View></View>
        <View style={styles.facts}><Text style={styles.fact}>{`Antes: ${oneDecimal(gain.weightBefore)} kg`}</Text>{gain.latest ? <Text style={styles.fact}>{`Agora: ${oneDecimal(gain.latest.weight)} kg`}</Text> : null}<Text style={styles.fact}>{`IMC antes da gravidez: ${oneDecimal(gain.before)}`}</Text></View>
      </View>
      {recordWeight}
    </>} right={<>
      <View style={styles.card}><Text style={styles.title}>Evolução</Text><Text style={styles.reading}>{sentence}</Text>
        {gain.targets ? <GainChart gain={gain} label={`Ganho de peso por semana. ${sentence}`} /> : null}</View>
      <View style={styles.card}><Text style={styles.title}>Por que não aparece o IMC</Text><Text style={styles.body}>O peso muda por causa do bebê, então as faixas comuns não valem. O que conta é quanto o peso sobe em cada fase.</Text></View>
    </>} />{edit}{note}</>);
  }

  const history = bmiHistory(records, person, stage), latest = history[0];
  if (!latest) return page(<><View style={styles.card}>
    <RoundIcon name="scale-bathroom" color={tone.tint} size={48} iconSize={25} />
    <Text style={[styles.title, { marginTop: 12 }]}>{weight ? "Falta um peso recente" : "Falta só o peso"}</Text>
    <Text style={[styles.body, { marginBottom: 14 }]}>{weight ? "O último peso é antigo demais para a altura de agora. Registre o peso de hoje para ver o IMC." : "Registre o peso de hoje para ver o IMC e começar a acompanhar a evolução."}</Text>
    {recordWeight}
  </View>{edit}{note}</>);

  const bands = bmiBands(person, stage, latest.time), band = bands && bandOf(bands, latest.bmi), scale = bmiScale(person, stage, latest.time);
  const range = okRange(person, stage, latest.time), waist = waistCheck(person, stage, records, latest.bmi);
  // Until one is picked: six months, or the shortest longer period with a line to draw.
  const days = period ?? [182, 365, 0].find(item => inPeriod(history, item).length > 1) ?? 182;
  const shown = inPeriod(history, days), trend = trendSentence(shown);
  const adult = adultLabel(latest.bmi), different = band && adult !== band.label;
  const childAge = stage.kind === "child" ? stage.age : null;

  const hero = <View style={[styles.hero, heroShadow]}><HeroBackground pal={pal} />
    <Text style={styles.heroLabel}>{`${self ? "Seu IMC" : `IMC de ${name}`} · ${measuredAgo(latest.time)}`}</Text>
    <View style={styles.heroRow}><Text style={styles.heroValue}>{oneDecimal(latest.bmi)}</Text>{band ? <View style={styles.tag}><Text style={styles.tagText}>{stage.kind === "child" && band.ok ? "Adequado para a idade" : band.label}</Text></View> : null}</View>
    {scale ? <BmiScale scale={scale} value={latest.bmi} onDark labels /> : null}
    <View style={styles.facts}><Text style={styles.fact}>{`Peso: ${oneDecimal(latest.weight)} kg`}</Text><Text style={styles.fact}>{`Altura: ${(person.heightCm / 100).toFixed(2).replace(".", ",")} m`}</Text></View>
  </View>;

  const rightRange = stage.kind === "unknown" ? <View style={styles.card}><Text style={styles.title}>Qual é a faixa certa?</Text><Text style={[styles.body, { marginBottom: 14 }]}>A faixa muda com a idade. Informe a data de nascimento para o MEDSCAN escolher a certa.</Text><BodyForm key={personId} person={person} only={["birthDate"]} onSaved={saved} /></View>
    : stage.kind === "adult" ? null : <View style={styles.card}><Text style={styles.title}>{`A faixa certa para ${self ? "você" : name}`}</Text>
      <View style={styles.versus}>
        <View style={[styles.versusBox, { backgroundColor: colors.background }]}><Text style={styles.versusSub}>Tabela de adulto</Text><Text style={[styles.versusValue, different && { color: colors.textMuted, textDecorationLine: "line-through" }]}>{adult}</Text></View>
        <View style={[styles.versusBox, { backgroundColor: tone.band }]}><Text style={[styles.versusSub, { color: tone.bandInk }]}>{stage.kind === "older" ? "60 anos ou mais" : `${person.sex === "female" ? "Menina" : "Menino"}, ${childAge} anos`}</Text><Text style={[styles.versusValue, { color: tone.bandInk }]}>{band.label}</Text></View>
      </View>
      <Text style={styles.body}>{stage.kind === "older" ? "A partir dos 60, a faixa adequada fica entre 22 e 27, porque pouco peso também preocupa nessa idade." : `Até os 19 anos, a faixa muda com a idade e o sexo biológico. Agora, vai de ${comma(range[0])} a ${comma(range[1])}.`}</Text>
    </View>;

  const vitalRow = id => { const type = vitalType(id), [now, before] = vitalHistory(records, type), color = isDark ? type.darkColor : type.color;
    return <TouchableOpacity key={id} accessibilityRole="button" onPress={() => now ? navigation.navigate("Vitals", { personId, type: id }) : setRecording(type)} style={styles.row}>
      <RoundIcon name={type.icon} color={color} size={38} iconSize={19} />
      <View style={{ flex: 1, minWidth: 0 }}><Text style={styles.rowTitle}>{type.short}</Text><Text style={styles.muted}>{now ? `${measuredAgo(now.time)}${before ? `, antes era ${formatVital(before.value, type)}` : ""}` : "Sem registro ainda"}</Text></View>
      {now ? <Text style={styles.rowValue}>{formatVital(now.value, type)}<Text style={styles.muted}> {type.unit}</Text></Text> : <Text style={styles.editText}>Registrar</Text>}
    </TouchableOpacity>; };
  const bar = (label, value, max, color) => <View style={styles.barRow}><View style={{ width: 118 }}><Text style={styles.muted}>{label}</Text><Text style={styles.barValue}>{`${comma(value)} cm`}</Text></View>
    <View style={styles.track}><View style={{ width: `${value / max * 100}%`, height: 18, borderRadius: 9, backgroundColor: color }} /></View></View>;
  const waistType = vitalType("waist"), full = waist?.half ? Math.max(waist.waist, waist.half) * 1.12 : 1;
  const context = stage.kind === "child" ? <View style={styles.card}><Text style={styles.title}>Além do IMC</Text><Text style={styles.body}>Nessa fase, o mais importante é a curva ao longo do tempo. Um valor sozinho diz pouco, e quem avalia é o pediatra.</Text></View>
    : stage.kind === "unknown" ? null : <View style={styles.card}><Text style={styles.title}>O IMC junto das outras medidas</Text><Text style={styles.reading}>{readingSentence(bands, latest.bmi, waist)}</Text>
      {waist.status === "ok" ? <View style={{ gap: 8 }}>{bar("Cintura", waist.waist, full, isDark ? waistType.darkColor : "#23836C")}{bar("Metade da altura", waist.half, full, isDark ? "#5E7378" : "#A9B5B1")}</View>
        : waist.status === "notUseful" ? null : <TouchableOpacity accessibilityRole="button" onPress={() => setRecording(waistType)} style={styles.ask}><RoundIcon name="tape-measure" color={isDark ? waistType.darkColor : waistType.color} size={38} iconSize={19} /><Text style={styles.askText}>{waist.status === "old" ? "A última medida da cintura tem mais de 6 meses. Medir de novo" : "Medir a cintura, entre a última costela e o osso do quadril"}</Text><MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} /></TouchableOpacity>}
      {vitalRow("bloodPressure")}{vitalRow("glucose")}
    </View>;

  const evolution = <View style={styles.card}><Text style={styles.title}>Evolução</Text>
    <View style={styles.segment}>{PERIODS.map(([label, option]) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: days === option }} onPress={() => setPeriod(option)} style={[styles.segmentItem, days === option && { backgroundColor: colors.primary }]}><Text style={[styles.segmentText, days === option && { color: colors.surface }]}>{label}</Text></TouchableOpacity>)}</View>
    <Text style={styles.reading}>{trend || (shown.length ? "O gráfico aparece a partir do 2º peso neste período." : "Sem pesos registrados neste período.")}</Text>
    {shown.length > 1 ? <BmiChart history={shown} person={person} stage={stage} label={trend} /> : null}
  </View>;

  return page(<><Columns left={<>{hero}{rightRange}{evolution}</>} right={<>{context}{recordWeight}</>} />{edit}{note}</>);
}

function Button({ title, icon, onPress, styles, colors }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.button}><MaterialCommunityIcons name={icon} size={20} color={colors.surface} /><Text style={styles.buttonText}>{title}</Text></TouchableOpacity>;
}

const createStyles = colors => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 18, paddingTop: 10, paddingBottom: 120, gap: 12 },
  topbar: { flexDirection: "row", marginTop: 4 },
  peopleRow: { flexGrow: 0, marginHorizontal: -18 },
  people: { gap: 8, paddingHorizontal: 18, paddingVertical: 4 },
  person: { minWidth: 82, maxWidth: 140, minHeight: 56, borderRadius: 18, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...softShadow, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  personName: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  personSub: { fontFamily, fontSize: 12.5, color: colors.textMuted, marginTop: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 18, ...softShadow },
  title: { fontFamily, fontSize: 17, fontWeight: "600", letterSpacing: -0.3, color: colors.text },
  body: { fontFamily, fontSize: 14.5, lineHeight: 21, color: colors.text, marginTop: 6 },
  reading: { fontFamily, fontSize: 16, lineHeight: 23, fontWeight: "500", color: colors.text, marginTop: 8, marginBottom: 14 },
  muted: { fontFamily, fontSize: 13, lineHeight: 18, fontWeight: "400", color: colors.textMuted },
  hero: { borderRadius: 28, padding: 20, overflow: "hidden" },
  heroLabel: { fontFamily, fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.8)" },
  heroRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 12 },
  heroValue: { fontFamily, fontSize: 58, lineHeight: 68, fontWeight: "600", letterSpacing: -2, color: "#FFFFFF" },
  heroUnit: { fontSize: 19, letterSpacing: 0, fontWeight: "500" },
  tag: { backgroundColor: "#FFFFFF", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  tagText: { fontFamily, fontSize: 14, fontWeight: "600", color: "#0A2722" },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.15)", marginTop: 6, paddingTop: 13 },
  fact: { fontFamily, fontSize: 14, color: "#FFFFFF" },
  versus: { flexDirection: "row", gap: 8, marginTop: 12, marginBottom: 4 },
  versusBox: { flex: 1, minWidth: 0, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 },
  versusSub: { fontFamily, fontSize: 13, color: colors.textMuted },
  versusValue: { fontFamily, fontSize: 16.5, fontWeight: "600", letterSpacing: -0.3, color: colors.text, marginTop: 2 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  barValue: { fontFamily, fontSize: 17, fontWeight: "600", color: colors.text },
  track: { flex: 1, height: 18, borderRadius: 9, backgroundColor: colors.background, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 12, paddingTop: 12 },
  rowTitle: { fontFamily, fontSize: 15, fontWeight: "600", color: colors.text },
  rowValue: { fontFamily, fontSize: 17, fontWeight: "600", color: colors.text },
  ask: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 12, backgroundColor: colors.background },
  askText: { flex: 1, fontFamily, fontSize: 14, lineHeight: 19, fontWeight: "600", color: colors.text },
  segment: { flexDirection: "row", backgroundColor: colors.background, borderRadius: 999, padding: 3, marginTop: 12 },
  segmentItem: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 999 },
  segmentText: { fontFamily, fontSize: 13, fontWeight: "600", color: colors.textMuted },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 999, backgroundColor: colors.primary, marginTop: 2 },
  buttonText: { fontFamily, fontSize: 16, fontWeight: "600", color: colors.surface },
  edit: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44 },
  editText: { fontFamily, fontSize: 14, fontWeight: "600", color: colors.primary },
  footnote: { fontFamily, fontSize: 12.5, lineHeight: 18, color: colors.textMuted, textAlign: "center", paddingHorizontal: 12 },
  login: { flexDirection: "row", alignItems: "center", gap: 12 },
  loginText: { flex: 1, fontFamily, fontSize: 14, fontWeight: "600", color: colors.text }
});
