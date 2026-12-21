import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import api from "../api/client";
import Button from "./Button";
import { RoundIcon, switchColors } from "./IosKit";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { pushSupport, currentSubscription, enablePush, disablePush, refreshPush } from "../utils/pushNotifications";

const HINTS = {
  "ios-install": "No iPhone, os lembretes funcionam só com o MEDSCAN instalado: no Safari, toque em Compartilhar › Adicionar à Tela de Início e abra o app pelo ícone.",
  "ios-old": "Atualize o iPhone para o iOS 16.4 ou mais novo para receber lembretes.",
  denied: "As notificações estão bloqueadas para o MEDSCAN. Libere nas configurações do navegador ou do celular e volte aqui.",
  insecure: "Os lembretes precisam do site seguro (https).",
  unsupported: "Este navegador não recebe notificações. No Android, use o Chrome; no iPhone, o app instalado na Tela de Início.",
  native: "Os lembretes no celular funcionam pelo app instalado a partir do site."
};

function Row({ title, description, value, onValueChange, disabled }) {
  const { colors, styles: s } = useAppTheme(createStyles);
  return <View style={s.row}><View style={s.copy}><Text style={s.title}>{title}</Text><Text style={s.muted}>{description}</Text></View><Switch accessibilityLabel={title} disabled={disabled} value={value} onValueChange={onValueChange} {...switchColors(colors)} /></View>;
}

// Perfil › Notificações: turn medication / appointment reminders on for this device.
export default function PushRemindersPanel() {
  const { colors, styles: s } = useAppTheme(createStyles);
  const [server, setServer] = useState(null);
  const [failed, setFailed] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);
  const support = pushSupport();

  useEffect(() => {
    let active = true;
    api.get("/push/settings").then(({ data }) => { if (active) setServer(data); }).catch(() => { if (active) setFailed(true); });
    currentSubscription().then(subscription => { if (active) setSubscribed(Boolean(subscription)); });
    refreshPush().catch(() => {});
    return () => { active = false; };
  }, []);

  async function run(kind, task) {
    if (busy) return;
    setBusy(kind); setMessage(null);
    try { await task(); } catch (error) { setMessage({ error: true, text: error?.response?.data?.message || error?.message || "Não foi possível concluir. Tente novamente." }); }
    finally { setBusy(""); }
  }
  const turnOn = () => run("toggle", async () => {
    await enablePush(server?.publicKey);
    setSubscribed(true);
    setMessage({ text: "Pronto! Este aparelho vai receber os lembretes. Toque em Enviar teste para ver como fica." });
  });
  const turnOff = () => run("toggle", async () => {
    await disablePush();
    setSubscribed(false);
    setMessage({ text: "Lembretes desligados neste aparelho." });
  });
  const save = changes => run("prefs", async () => {
    const previous = server.prefs;
    setServer(current => ({ ...current, prefs: { ...current.prefs, ...changes } }));
    try { const { data } = await api.put("/push/settings", changes); setServer(data); }
    catch (error) { setServer(current => ({ ...current, prefs: previous })); throw error; }
  });
  const sendTest = () => run("test", async () => {
    const subscription = await currentSubscription();
    const { data } = await api.post("/push/test", { endpoint: subscription?.endpoint });
    setMessage({ text: data.kind === "medication" ? "Enviado! Chega em alguns segundos, com os botões Tomei e Adiar (no Android). Se tocar em Tomei, a dose é registrada de verdade." : "Enviado! A notificação chega em alguns segundos." });
  });

  const prefs = server?.prefs;
  const available = server?.enabled === true;
  let status;
  if (!server && !failed) status = "Verificando…";
  else if (failed) status = "Não foi possível carregar. Verifique a internet.";
  else if (!available) status = "Indisponível no momento.";
  else if (!support.supported) status = support.reason === "ios-install" ? "Instale o app para ativar" : "Não disponível neste navegador.";
  else status = subscribed ? "Ativo neste aparelho" : "Desligado neste aparelho";
  const on = available && support.supported && subscribed;

  return <View style={s.panel}>
    <View style={s.head}>
      <RoundIcon name={on ? "bell-ring-outline" : "bell-outline"} color={on ? colors.primary : colors.alertText} size={44} iconSize={21} />
      <View style={s.copy}><Text style={s.heading}>Lembretes no celular</Text><Text style={[s.muted, on && { color: colors.primary, fontWeight: "600" }]}>{status}</Text></View>
      {!server && !failed ? <ActivityIndicator color={colors.primary} /> : null}
    </View>
    {available && !support.supported ? <View style={s.tip}><Icon name="information-outline" size={20} color={colors.primary} /><Text style={[s.muted, s.copy]}>{HINTS[support.reason] || HINTS.unsupported}</Text></View> : null}
    {available && support.supported ? <Button title={subscribed ? "Desligar neste aparelho" : "Ativar lembretes neste aparelho"} variant={subscribed ? "soft" : "primary"} loading={busy === "toggle"} disabled={Boolean(busy) && busy !== "toggle"} onPress={subscribed ? turnOff : turnOn} /> : null}
    {available && prefs ? <View style={s.group}>
      <Row title="Remédios" description="Aviso antes de cada horário. Inclui os familiares que você acompanha." value={prefs.medications} disabled={busy === "prefs"} onValueChange={value => save({ medications: value })} />
      {prefs.medications ? <View style={s.row}>
        <View style={s.copy}><Text style={s.title}>Avisar antes</Text><Text style={s.muted}>Quanto tempo antes do horário</Text></View>
        <View style={s.segment} accessibilityRole="radiogroup">{[5, 10].map(minutes => { const selected = prefs.leadMinutes === minutes; return <TouchableOpacity key={minutes} accessibilityRole="radio" accessibilityState={{ selected }} disabled={busy === "prefs"} onPress={() => !selected && save({ leadMinutes: minutes })} style={[s.segmentItem, selected && s.segmentOn]}><Text style={[s.segmentText, selected && s.segmentTextOn]}>{minutes} min</Text></TouchableOpacity>; })}</View>
      </View> : null}
      <View style={s.divider} />
      <Row title="Consultas" description="Na véspera, a partir das 18h (horário de Brasília)." value={prefs.appointments} disabled={busy === "prefs"} onValueChange={value => save({ appointments: value })} />
      <View style={s.divider} />
      <Row title="Mostrar nomes na notificação" description={prefs.showNames ? "A tela bloqueada mostra o nome do remédio ou da consulta." : "Discreto: a tela bloqueada mostra só “Lembrete de remédio”."} value={prefs.showNames} disabled={busy === "prefs"} onValueChange={value => save({ showNames: value })} />
    </View> : null}
    {on ? <Button title="Enviar notificação de teste" variant="soft" icon="send-outline" loading={busy === "test"} disabled={Boolean(busy) && busy !== "test"} onPress={sendTest} /> : null}
    {message ? <Text accessibilityRole="alert" style={message.error ? s.error : s.success}>{message.text}</Text> : null}
  </View>;
}

const createStyles = colors => StyleSheet.create({
  panel: { gap: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  heading: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text },
  title: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text },
  muted: { fontFamily, fontSize: 12.5, lineHeight: 17, color: colors.textMuted },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  group: { backgroundColor: colors.background, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  tip: { backgroundColor: colors.background, padding: 14, borderRadius: 16, flexDirection: "row", gap: 10 },
  segment: { flexDirection: "row", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 2 },
  segmentItem: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 8 },
  segmentOn: { backgroundColor: colors.primary },
  segmentText: { fontFamily, fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  segmentTextOn: { color: "#FFFFFF" },
  error: { fontFamily, color: colors.danger, fontSize: 13, lineHeight: 19 },
  success: { fontFamily, color: colors.primary, fontSize: 13, lineHeight: 19 }
});
