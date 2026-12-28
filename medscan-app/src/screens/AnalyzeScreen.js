import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../context/ThemeContext";
import { useDesktop, useWide, desktopPage } from "../utils/responsive";
import React, { useEffect, useState, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import BottomTab from "../components/BottomTab";
import { CircleButton, RoundIcon, softShadow } from "../components/IosKit";
import AiConsentModal from "../components/AiConsentModal";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { fontFamily } from "../constants/theme";
import { cardPatch, chatEmergency, chatPatch, chatState, finishedChat, MAX_ADDITION, nextChatStep, pendingAddition, resumedChat, skipPatch, STEP_PROMPTS, STEP_CHIPS } from "../utils/analysisChat";
import { reportedLines } from "../utils/answerText";
import AnswerCard, { EmergencyCard } from "../components/AnswerCard";
import { attachmentsFromRecords, vitalPrompt } from "../utils/chatVitals";
import { VITAL_TYPES, vitalType } from "../utils/vitalTypes";
import { Sparkline } from "../components/IosKit";
import {
  DEFAULT_MONITORED_PERSON_ID,
  MONITORED_PERSON_STORAGE_KEY,
  getMonitoredPeople,
  findMonitoredPerson
} from "../utils/monitoredPeople";
import { getStoredItem, setStoredItem } from "../utils/storage";

import useAnalysisDraft from "../utils/useAnalysisDraft";
import { durableAttachment, releaseAttachment } from "../utils/draftStorage";

export default function AnalyzeScreen({ navigation, route }) {
  const { colors, styles } = useAppTheme(createStyles);
  const desktop = useDesktop(), wide = useWide();
  const { user, token, bootstrapping } = useAuth();
  const [sessionExpired, setSessionExpired] = useState(false);
  const needsLogin = !bootstrapping && (!user || !token || sessionExpired);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [people, setPeople] = useState(() => getMonitoredPeople(user));
  const [personId, setPersonId] = useState(route.params?.monitoredPersonId || DEFAULT_MONITORED_PERSON_ID);
  const [peopleReady, setPeopleReady] = useState(false);
  const owner = user?._id || user?.id;
  // Opened from an orientation already saved: the conversation goes on from it.
  const resume = route.params?.resume?._id ? route.params.resume : null;
  const emptyDraft = {
    symptoms: route.params?.initialSymptoms || "", selectedType: route.params?.type || "symptoms",
    selectedImage: null, attachmentType: "image", duration: "", intensity: "", context: "", skipped: [], vital: null, turns: [], asking: false, dismissed: [], status: "editing"
  };
  const draft = useAnalysisDraft(owner ? resume ? `chat:${owner}:${resume._id}` : `analysis:${owner}:${personId}` : null,
    resume ? { ...emptyDraft, symptoms: reportedLines(resume).join("\n"), ...resumedChat(resume) } : emptyDraft, finishedChat);
  const { symptoms, selectedType, selectedImage, attachmentType, duration, intensity, context, vital } = draft.value;
  const [vitalOptions, setVitalOptions] = useState([]);
  const chat = chatState(draft.value);
  const intake = chat.phase === "intake";
  const step = intake ? nextChatStep(draft.value) : chat.phase;
  const emergency = chatEmergency(draft.value);
  const [text, setText] = useState("");
  const [inputHeight, setInputHeight] = useState(INPUT_MIN);
  const inputRef = useRef(null);
  // On the web a textarea never shrinks by itself: measure it from zero on every change.
  useEffect(() => {
    const element = Platform.OS === "web" ? inputRef.current : null;
    if (!element?.style) return;
    element.style.height = "0px";
    element.style.height = `${Math.min(INPUT_MAX, Math.max(INPUT_MIN, element.scrollHeight))}px`;
  }, [text]);
  const [attachMenu, setAttachMenu] = useState(false);
  const scrollRef = useRef(null);
  const person = findMonitoredPerson(personId, people);
  const firstName = String(person.name || "").split(" ")[0];
  const change = field => value => { if (!loading) draft.update({ [field]: value, status: "editing" }); };
  const setSymptoms = change("symptoms"), setSelectedType = change("selectedType");
  const setDuration = change("duration"), setIntensity = change("intensity"), setContext = change("context");
  useEffect(() => () => requestRef.current?.abort(), [owner]);

  useEffect(() => {
    let mounted = true;
    setPeopleReady(false);
    setErrorMessage("");
    setSessionExpired(false);
    if (bootstrapping || !user || !token) return;
    async function loadPeople() {
      try {
        const storedId = await getStoredItem(MONITORED_PERSON_STORAGE_KEY);
        const { data } = await api.get("/profile");
        const loaded = getMonitoredPeople(data.user || user, data.profile?.relatives || []);
        const requestedId = route.params?.monitoredPersonId || storedId || DEFAULT_MONITORED_PERSON_ID;
        // A stale stored person (e.g. a removed relative) falls back to the account owner.
        const finalId = loaded.some(person => person.id === requestedId) ? requestedId : DEFAULT_MONITORED_PERSON_ID;
        if (mounted) { setPeople(loaded); setPersonId(finalId); setPeopleReady(true); }
      } catch (error) {
        if (!mounted) return;
        if (error.response?.status === 401 || error.response?.status === 403) {
          setSessionExpired(true);
        } else {
          setErrorMessage("Não foi possível carregar as pessoas do prontuário. Verifique sua conexão e reabra esta tela.");
        }
      }
    }
    loadPeople();
    return () => { mounted = false; };
  }, [user, token, bootstrapping, route.params?.monitoredPersonId, route.params?.revision]);
  useEffect(() => {
    let active = true;
    setVitalOptions([]);
    if (bootstrapping || !token) return undefined;
    api.get(`/monitoring/history?personId=${encodeURIComponent(personId)}`)
      .then(response => { if (active) setVitalOptions(attachmentsFromRecords(Array.isArray(response.data?.records) ? response.data.records : [])); })
      .catch(() => {});
    return () => { active = false; };
  }, [personId, token, bootstrapping]);
  async function pickImage(type) {
    if (loading || !draft.ready) return;
    setSelectedType(type);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Permissão necessária", "Autorize o acesso à galeria para enviar imagens ou exames.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.85
    });

    if (!result.canceled && result.assets?.length) {
      try {
        const asset = await durableAttachment(result.assets[0]);
        const saved = await draft.update({ selectedImage: asset, attachmentType: type, selectedType: type });
        if (saved) await releaseAttachment(selectedImage);
      } catch { setErrorMessage("Não foi possível guardar o anexo. Selecione-o novamente."); }
    }
  }

  async function appendImageToFormData(formData, image) {
    const filename = image.fileName || `medscan-${Date.now()}.jpg`;
    const mimeType = image.mimeType || "image/jpeg";

    if (Platform.OS === "web") {
      const response = await fetch(image.uri);
      const blob = await response.blob();
      formData.append("image", blob, filename);
      return;
    }

    formData.append("image", {
      uri: image.uri,
      name: filename,
      type: mimeType
    });
  }

  const [consentVisible, setConsentVisible] = useState(false);
  // Sends the report, or what was added after the last orientation.
  async function submit() {
    const value = draft.value, addition = pendingAddition(value);
    if (emergency || !peopleReady || !draft.ready || loading || requestRef.current) return;
    if (!intake && !addition) return;
    if (addition.length > MAX_ADDITION) {
      draft.update({ autoSend: false });
      setErrorMessage("Suas respostas passaram de 4.000 caracteres. Comece uma nova conversa com um resumo.");
      return;
    }
    setErrorMessage("");
    setLoading(true);
    const controller = new AbortController();
    requestRef.current = controller;
    await draft.update({ status: "submitting", autoSend: false });

    try {
      const formData = new FormData();
      if (intake) {
        const monitoredPerson = findMonitoredPerson(personId, people);
        await setStoredItem(MONITORED_PERSON_STORAGE_KEY, monitoredPerson.id);
        formData.append("symptoms", [symptoms.trim() || (vital ? "Quero entender este resultado." : ""), vitalPrompt(vital), duration && `Duração: ${duration}`, intensity && `Intensidade: ${intensity}`, context && `Contexto adicional: ${context}`].filter(Boolean).join("\n"));
        formData.append("type", selectedImage ? attachmentType : "symptoms");
        formData.append("monitoredPersonId", monitoredPerson.id);
        formData.append("monitoredPersonName", monitoredPerson.name);
        if (selectedImage) await appendImageToFormData(formData, selectedImage);
      } else {
        formData.append("parentAnalysisId", chat.analysis._id);
        formData.append("additionalInfo", addition);
        formData.append("type", "symptoms");
      }
      if (value.dismissed?.length) formData.append("emergencyDismissed", "true");

      const { data } = await api.post("/ai/analyze", formData, {
        headers: {
          "Content-Type": "multipart/form-data"
        },
        signal: controller.signal,
        timeout: 150000
      });

      if (!data.analysis?._id) throw new Error("A resposta recebida não confirmou o registro da análise.");
      await draft.update({ ...cardPatch(value, data.analysis), selectedImage: null, sentAttachment: selectedImage ? attachmentType : value.sentAttachment || null });
      await releaseAttachment(selectedImage).catch(() => {});
    } catch (error) {
      if (error.response?.data?.code === "AI_CONSENT_REQUIRED") {
        // Nothing was sent: the answers wait here for the person's decision.
        await draft.update({ status: "editing" });
        setConsentVisible(true);
        return;
      }
      await draft.update({ status: "interrupted" });
      if (error.code === "ERR_CANCELED") return;
      if (error.response?.status === 401 || error.response?.status === 403) {
        setSessionExpired(true);
        setPeopleReady(false);
        return;
      }
      const message =
        error.response?.data?.message ||
        (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
          ? "A análise demorou mais que o esperado. Aguarde alguns segundos e tente novamente."
          : "Não foi possível concluir a análise agora. Verifique sua conexão e tente novamente.");

      setErrorMessage(message);
    } finally {
      requestRef.current = null;
      setLoading(false);
    }
  }
  // The last answer sends the conversation by itself, unless there is a warning on screen.
  const sendNow = Boolean(draft.value.autoSend) && !emergency && draft.ready && peopleReady && !needsLogin && !loading;
  useEffect(() => { if (sendNow) submit(); }, [sendNow]);

  const busy = loading || !draft.ready;
  const hasDraft = Boolean(symptoms || selectedImage || duration || context || intensity || vital || draft.value.turns?.length);
  const intensityOptions = [["Leve", "#4CAF7A"], ["Moderada", "#E0A93A"], ["Intensa", "#D9534F"]];
  function send(value) {
    if (busy || emergency) return;
    const patch = chatPatch(draft.value, value);
    if (!patch) return;
    setText("");
    setErrorMessage("");
    draft.update({ ...patch, status: "editing" });
  }
  function skip() {
    const patch = skipPatch(draft.value);
    if (patch && !busy) draft.update({ ...patch, status: "editing" });
  }
  async function restart() {
    if (busy) return;
    if (await draft.clear()) await releaseAttachment(selectedImage).catch(() => {});
    setErrorMessage("");
    if (resume) navigation.setParams({ resume: undefined, monitoredPersonId: undefined });
  }
  function dismissEmergency() {
    if (!busy && emergency) draft.update({ dismissed: [...(draft.value.dismissed || []), ...emergency.ruleIds] });
  }
  // The API may still answer with the warning, for example on an older record.
  const answeredEmergency = chat.analysis?.result?.emergency;
  function dismissAnswer() {
    if (!busy) draft.update({ dismissed: [...(draft.value.dismissed || []), ...(answeredEmergency.ruleIds || [])], turns: [...draft.value.turns, { me: "Não é uma emergência agora." }], autoSend: true });
  }
  const openAnswer = analysis => navigation.navigate("Result", { analysis, caseVersions: (draft.value.turns || []).map(turn => turn.card).filter(Boolean), imageUri: null, fromChat: String(chat.analysis?._id || "") });
  const whenShort = time => { const days = Math.floor((Date.now() - time) / 86400000); return days <= 0 ? "hoje" : days === 1 ? "ontem" : `${days} d`; };
  const whenLabel = time => { const days = Math.floor((Date.now() - time) / 86400000); return days <= 0 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`; };
  function chooseAttachment(type) { setAttachMenu(false); pickImage(type); }

  const bot = (key, children) => <View key={key} style={styles.botRow}><View style={styles.botAvatar}><MaterialCommunityIcons name="stethoscope" size={15} color={colors.primary} /></View><View style={[styles.botBubble, wide && styles.onCard]}>{children}</View></View>;
  const botText = (key, value) => bot(key, <Text style={styles.botText}>{value}</Text>);
  const mine = (key, children) => <View key={key} style={styles.mineRow}><View style={styles.mineBubble}>{children}</View></View>;
  const chip = (label, onPress, icon) => <TouchableOpacity key={label} accessibilityRole="button" onPress={onPress} disabled={busy} style={styles.chip}>{icon ? <MaterialCommunityIcons name={icon} size={16} color={colors.primary} style={{ marginRight: 6 }} /> : null}<Text style={styles.chipText}>{label}</Text></TouchableOpacity>;

  const vitalGrid = <View style={[styles.vitalGrid, wide && { marginLeft: 0 }]}>
    {VITAL_TYPES.map(type => {
      const item = vitalOptions.find(option => option.typeId === type.id);
      return <TouchableOpacity key={type.id} accessibilityRole="button" accessibilityLabel={item ? `Perguntar sobre ${item.title}` : `${type.title}: sem registro. Registrar`} disabled={busy}
        onPress={() => item ? draft.update({ vital: item, status: "editing" }) : navigation.navigate("Vitals", { record: type.id, personId })} style={[styles.vitalTile, !item && styles.vitalEmpty]}>
        <View style={styles.vitalHead}><MaterialCommunityIcons name={type.icon} size={15} color={type.color} /><Text style={styles.vitalName} numberOfLines={1}>{VITAL_LABELS[type.id] || type.short}</Text></View>
        <Text style={[styles.vitalValue, !item && { color: colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>{item ? item.value : "—"}</Text>
        <Text style={styles.vitalWhen} numberOfLines={1}>{item ? `${item.unit} · ${whenShort(item.time)}` : "Registrar"}</Text>
      </TouchableOpacity>;
    })}
  </View>;

  const thread = [];
  thread.push(botText("hello", `Oi${user?.name ? `, ${String(user.name).split(" ")[0]}` : ""}! ${person.id === DEFAULT_MONITORED_PERSON_ID ? "Como você está?" : `Vamos olhar a saúde de ${firstName}.`} Escolha como quer começar ou me conte aqui embaixo.`));
  if (step === "describe") {
    thread.push(<View key="cards" style={styles.cards}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Enviar exame" disabled={busy} onPress={() => pickImage("exam")} style={styles.startCard}>
        <RoundIcon name="file-document-outline" color="#2E987E" size={42} />
        <View><Text style={styles.startTitle}>Enviar exame</Text><Text style={styles.startSub}>Sangue, urina, laudos</Text></View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Enviar imagem" disabled={busy} onPress={() => pickImage("image")} style={styles.startCard}>
        <RoundIcon name="camera-outline" color="#C4833F" size={42} />
        <View><Text style={styles.startTitle}>Enviar imagem</Text><Text style={styles.startSub}>Pele, lesões, raio-x</Text></View>
      </TouchableOpacity>
    </View>);
    if (token && !wide) {
      thread.push(<Text key="vlabel" style={styles.sectionLabel}>Ou pergunte sobre um sinal seu</Text>);
      thread.push(<React.Fragment key="vitals">{vitalGrid}</React.Fragment>);
    }
  }
  if (selectedImage) thread.push(mine("image", <View><Image source={{ uri: selectedImage.uri }} style={styles.sentImage} /><Text style={styles.mineText}>{attachmentType === "exam" ? "Exame enviado" : "Imagem enviada"}</Text></View>));
  else if (draft.value.sentAttachment) thread.push(mine("image", <Text style={styles.mineText}>{draft.value.sentAttachment === "exam" ? "Exame enviado" : "Imagem enviada"}</Text>));
  if (vital || symptoms) thread.push(mine("symptoms", <View>
    {vital ? <View style={[styles.attach, symptoms ? { marginBottom: 8 } : null]}>
      <Text style={styles.attachLabel}>{vital.title} · {whenLabel(vital.time)}</Text>
      <Text style={styles.attachValue}>{vital.value} {vital.unit}</Text>
      {vital.series?.length > 1 ? <Sparkline values={vital.series} color="#FFFFFF" height={26} marginTop={6} /> : null}
    </View> : null}
    {symptoms ? <Text style={styles.mineText}>{symptoms}</Text> : <Text style={styles.mineText}>Quero entender este resultado.</Text>}
  </View>));
  const answered = { duration, context };
  // With a warning on screen, only what was already answered shows.
  if (!draft.value.resumed && step !== "describe") ["duration", "context"].forEach(name => {
    const skipped = (draft.value.skipped || []).includes(name);
    if (!answered[name] && !skipped && (emergency || step !== name)) return;
    thread.push(botText(`q-${name}`, STEP_PROMPTS[name]));
    if (answered[name]) thread.push(mine(`a-${name}`, <Text style={styles.mineText}>{answered[name]}</Text>));
    else if (skipped) thread.push(mine(`a-${name}`, <Text style={[styles.mineText, { opacity: 0.8 }]}>{name === "context" ? "Não, é isso" : "Prefiro pular"}</Text>));
  });
  if (step === "done" && !loading && !emergency) thread.push(botText("done", STEP_PROMPTS.done));
  const question = (key, index, total, text) => bot(key, <><Text style={styles.questionCount}>{index ? `Pergunta ${index + 1} de ${total}` : `Para melhorar a orientação · 1 de ${total}`}</Text><Text style={styles.botText}>{text}</Text></>);
  let round = 0, total = 0, cards = 0;
  (draft.value.turns || []).forEach((turn, index) => {
    if (turn.card) {
      cards += 1; round = 0;
      total = chatState({ turns: [turn] }).questions.length;
      const alert = turn.card.result?.emergency;
      thread.push(<View key={`t${index}`} style={wide && styles.cardWide}>{alert ? <EmergencyCard signs={alert.signs} selfHarm={alert.selfHarm} /> : <AnswerCard analysis={turn.card} updated={cards > 1 || Boolean(turn.card.parentAnalysisId)} onOpen={() => openAnswer(turn.card)} />}</View>);
    } else if (turn.q) {
      thread.push(question(`q${index}`, round, total, turn.q));
      thread.push(mine(`a${index}`, <Text style={[styles.mineText, !turn.a && { opacity: 0.8 }]}>{turn.a || "Prefiro pular"}</Text>));
      round += 1;
    } else thread.push(mine(`m${index}`, <Text style={styles.mineText}>{turn.me}</Text>));
  });
  const pending = pendingAddition(draft.value);
  const settled = step === "idle" && !loading && !emergency && !pending;
  if (step === "ask" && !emergency) thread.push(question("ask", chat.index, chat.questions.length, chat.questions[chat.index].text));
  if (settled && !answeredEmergency) thread.push(botText("end", `${cards > 1 ? "Pronto. Está salvo no seu prontuário." : "A orientação está salva no seu prontuário."} Se algo mudar, é só me contar aqui.${chat.analysis.type && chat.analysis.type !== "symptoms" ? " Ao atualizar, uso o texto da conversa, sem olhar a imagem de novo." : ""}`));
  if (emergency) thread.push(<View key="emergency" style={wide && styles.cardWide}><EmergencyCard signs={emergency.signs} selfHarm={emergency.selfHarm} /></View>);
  if (loading) thread.push(bot("typing", <View style={styles.typing}><ActivityIndicator size="small" color={colors.primary} /><Text style={styles.botText}>Preparando a orientação. Pode levar até dois minutos.</Text></View>));
  if (draft.value.status === "interrupted" && !loading && !errorMessage && !emergency) thread.push(botText("interrupted", "A tentativa anterior não foi confirmada. Confira o prontuário antes de enviar de novo, para não duplicar o relato. Suas respostas foram mantidas."));
  if (errorMessage) thread.push(<View key="err" style={styles.botRow}><View style={[styles.botBubble, { borderColor: colors.danger }]}><Text accessibilityRole="alert" style={[styles.botText, { color: colors.danger }]}>{errorMessage}</Text></View></View>);
  if (needsLogin) thread.push(bot("login", <View style={{ gap: 10 }}><Text style={styles.botText}>{sessionExpired ? "Sua sessão acabou. Entre de novo e a conversa continua aqui." : "Entre na sua conta para receber a orientação. A conversa fica salva."}</Text><TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Login", { returnToPrevious: true })} style={styles.loginButton}><Text style={styles.loginButtonText}>Entrar na minha conta</Text></TouchableOpacity></View>));

  const chips = [];
  if (!loading && !needsLogin) {
    const goChip = <TouchableOpacity key="go" accessibilityRole="button" onPress={submit} disabled={busy || !peopleReady} style={[styles.chip, styles.chipGo, (!peopleReady || busy) && { opacity: 0.5 }]}><Text style={[styles.chipText, { color: "#FFFFFF" }]}>{draft.value.status === "interrupted" ? "Tentar novamente" : "Receber orientação"}</Text></TouchableOpacity>;
    if (emergency) chips.push(chip("Não é uma emergência", dismissEmergency));
    else if (intake) {
      if (STEP_CHIPS[step]) STEP_CHIPS[step].forEach(label => chips.push(chip(label, () => send(label))));
      if (["duration", "context"].includes(step)) chips.push(chip(step === "context" ? "Não, é isso" : "Pular", skip));
      if (step === "done" && !draft.value.autoSend) chips.push(goChip);
    } else if (step === "ask") {
      chat.questions[chat.index].options.forEach(label => chips.push(chip(label, () => send(label))));
      chips.push(chat.index ? chip("Pular", skip) : chip("Agora não", () => draft.update({ asking: false })));
    } else if (pending) { if (!draft.value.autoSend) chips.push(goChip); }
    else if (answeredEmergency) chips.push(chip("Não é uma emergência", dismissAnswer));
    else {
      if (chat.questions.length && !chat.index) chips.push(chip(cards > 1 ? "Responder mais perguntas" : "Responder às perguntas", () => draft.update({ asking: true })));
      chips.push(chip("Nova conversa", restart));
    }
  }

  const intensityBox = !needsLogin && intake && !loading && !emergency ? <View style={[styles.intensityBox, wide && styles.railCard]}>
    <View style={styles.intensityHead}>
      <Text style={styles.intensityTitle}>Como está a intensidade?</Text>
      {intensity ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Limpar intensidade" disabled={busy} onPress={() => setIntensity("")} style={styles.clear}><MaterialCommunityIcons name="close" size={14} color={colors.textMuted} /></TouchableOpacity> : <Text style={styles.optional}>opcional</Text>}
    </View>
    <View style={styles.seg}>
      {intensityOptions.map(([label, dot]) => {
        const on = intensity === label;
        return <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: on }} disabled={busy} onPress={() => setIntensity(on ? "" : label)} style={[styles.segItem, on && styles.segOn]}>
          <View style={[styles.segDot, { backgroundColor: on ? "#FFFFFF" : dot }]} /><Text style={[styles.segText, on && { color: "#FFFFFF" }]}>{label}</Text>
        </TouchableOpacity>;
      })}
    </View>
  </View> : null;
  const peoplePills = people.length > 1 ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.peopleScroll} contentContainerStyle={[styles.peopleRow, wide && { paddingHorizontal: 0, paddingBottom: 0 }]}>
      {people.map(item => {
        const active = item.id === personId;
        const locked = loading || Boolean(route.params?.monitoredPersonId);
        return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={`Conversar sobre ${item.name}`} accessibilityState={{ selected: active, disabled: locked && !active }} disabled={locked} onPress={() => setPersonId(item.id)} style={[styles.personPill, active && styles.personPillActive, locked && !active && { opacity: 0.45 }]}>
          <View style={[styles.personDot, active && { backgroundColor: "rgba(255,255,255,0.22)" }]}><Text style={[styles.personInitial, active && { color: "#FFFFFF" }]}>{String(item.name || "?").charAt(0).toUpperCase()}</Text></View>
          <Text style={[styles.personName, active && { color: "#FFFFFF" }]} numberOfLines={1}>{item.id === DEFAULT_MONITORED_PERSON_ID ? "Eu" : String(item.name).split(" ")[0]}</Text>
        </TouchableOpacity>;
      })}
    </ScrollView>
  ) : null;
  // On a computer the shortcuts live beside the conversation.
  const rail = <ScrollView style={styles.rail} contentContainerStyle={styles.railContent} showsVerticalScrollIndicator={false}>
    {people.length > 1 ? <View style={styles.railCard}><Text style={styles.railTitle}>Sobre quem é a conversa</Text>{peoplePills}</View> : null}
    {intensityBox}
    {token && step === "describe" ? <View style={styles.railCard}><Text style={styles.railTitle}>Pergunte sobre um sinal seu</Text>{vitalGrid}</View> : null}
    <View style={styles.railNote}><MaterialCommunityIcons name="information-outline" size={16} color={colors.textMuted} /><Text style={styles.railNoteText}>A orientação é informativa e não substitui uma consulta. Em emergência, ligue 192.</Text></View>
  </ScrollView>;

  return (
    <SafeAreaView style={[styles.safe, desktop && desktopPage]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={wide ? styles.page : styles.flex}>
        <View style={[styles.column, desktop && styles.columnDesktop, wide && styles.chatCard]}>
          <View style={[styles.header, wide && styles.headerWide]}>
            {desktop ? null : <CircleButton icon="arrow-left" label="Voltar" colors={colors} onPress={() => navigation.goBack()} />}
            <View style={styles.contact}>
              <LinearGradient colors={["#2FA88C", "#0F6B5A"]} style={styles.contactAvatar}><MaterialCommunityIcons name="stethoscope" size={22} color="#FFFFFF" /></LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.contactName} numberOfLines={1}>Assistente MEDSCAN</Text>
                <Text style={styles.contactSub} numberOfLines={1}>{!peopleReady && !needsLogin ? "Carregando…" : `Conversando sobre ${person.id === DEFAULT_MONITORED_PERSON_ID ? "você" : person.name}`}</Text>
              </View>
            </View>
            {hasDraft ? <CircleButton icon="restart" label="Recomeçar conversa" colors={colors} onPress={restart} /> : null}
          </View>
          {wide ? null : peoplePills}
          <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={[styles.thread, wide && styles.threadWide]} showsVerticalScrollIndicator={false} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })} onLayout={() => scrollRef.current?.scrollToEnd({ animated: false })}>
            <Text style={styles.stamp}>{!draft.ready ? "Recuperando conversa…" : draft.notice && /recuperado/i.test(draft.notice) ? "Conversa recuperada deste dispositivo" : "Hoje"}</Text>
            {thread}
          </ScrollView>
          {chips.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">{chips}</ScrollView> : null}
          {attachMenu ? (
            <View style={styles.attachMenu}>
              <TouchableOpacity accessibilityRole="button" onPress={() => chooseAttachment("exam")} style={styles.attachItem}><RoundIcon name="file-document-outline" color={colors.primary} size={36} /><Text style={styles.attachText}>Enviar exame</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => chooseAttachment("image")} style={styles.attachItem}><RoundIcon name="camera-outline" color={colors.primary} size={36} /><Text style={styles.attachText}>Enviar imagem</Text></TouchableOpacity>
            </View>
          ) : null}
          {wide ? null : intensityBox}
          <View style={[styles.composer, wide && styles.composerWide]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Anexar exame ou imagem" disabled={busy || !intake || Boolean(emergency)} onPress={() => setAttachMenu(v => !v)} style={[styles.clip, (!intake || emergency) && { opacity: 0.35 }]}>
              <MaterialCommunityIcons name={attachMenu ? "close" : "paperclip"} size={22} color={colors.primary} />
            </TouchableOpacity>
            <TextInput
              ref={inputRef}
              style={[styles.input, Platform.OS !== "web" && { height: inputHeight }]}
              value={text}
              onChangeText={value => { setText(value); if (!value) setInputHeight(INPUT_MIN); }}
              onContentSizeChange={Platform.OS === "web" ? undefined : event => setInputHeight(Math.min(INPUT_MAX, Math.max(INPUT_MIN, Math.ceil(event.nativeEvent.contentSize.height) + 18)))}
              numberOfLines={1}
              editable={!busy && !emergency}
              multiline
              placeholder={step === "describe" ? "Descreva o que está sentindo" : emergency ? "Veja o aviso acima" : step === "done" ? "Acrescentar algo…" : step === "idle" ? "Conte o que mudou" : "Escreva sua resposta"}
              placeholderTextColor={colors.textMuted}
              onSubmitEditing={() => send(text)}
              blurOnSubmit={false}
              onKeyPress={desktop ? event => {
                // Computer keyboard: Enter sends, Shift+Enter breaks the line.
                const key = event.nativeEvent;
                if (key.key !== "Enter" || key.shiftKey || key.isComposing) return;
                event.preventDefault();
                send(text);
              } : undefined}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Enviar mensagem" disabled={busy || !text.trim()} onPress={() => send(text)} style={[styles.sendButton, (busy || !text.trim()) && { opacity: 0.4 }]}>
              <MaterialCommunityIcons name="arrow-up" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
        {wide ? rail : null}
        </View>
      </KeyboardAvoidingView>
      <BottomTab navigation={navigation} active="Analyze" />
      <AiConsentModal visible={consentVisible} onClose={() => setConsentVisible(false)} onAccept={() => { setConsentVisible(false); setTimeout(submit, 0); }} />
    </SafeAreaView>
  );
}

const INPUT_MIN = 40, INPUT_MAX = 120;
const VITAL_LABELS = { heartRate: "Pulso", temperature: "Temp." };
const createStyles = (colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  column: { flex: 1, width: "100%", maxWidth: 720, alignSelf: "center", paddingBottom: 96 },
  columnDesktop: { paddingTop: 16, paddingBottom: 16 },
  page: { flex: 1, flexDirection: "row", gap: 18, width: "100%", maxWidth: 1160, alignSelf: "center", paddingHorizontal: 32, paddingVertical: 28 },
  chatCard: { flex: 1, width: "auto", minWidth: 0, maxWidth: "none", alignSelf: "stretch", paddingTop: 0, paddingBottom: 8, borderRadius: 26, backgroundColor: colors.surface, overflow: "hidden", ...softShadow },
  headerWide: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  threadWide: { paddingHorizontal: 22, paddingVertical: 18, gap: 14 },
  composerWide: { marginHorizontal: 18, marginBottom: 10, marginTop: 4, backgroundColor: colors.background },
  onCard: { backgroundColor: colors.background },
  rail: { flexGrow: 0, flexShrink: 0, width: 340 },
  railContent: { gap: 14, paddingBottom: 8 },
  railCard: { marginHorizontal: 0, marginBottom: 0, padding: 16, borderRadius: 22, borderWidth: 0, backgroundColor: colors.surface },
  railTitle: { color: colors.text, fontFamily, fontSize: 15, fontWeight: "700", letterSpacing: -0.2, marginBottom: 12 },
  railNote: { flexDirection: "row", gap: 8, marginHorizontal: 6 },
  railNoteText: { flex: 1, color: colors.textMuted, fontFamily, fontSize: 12, lineHeight: 17 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  contact: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  contactAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  contactName: { color: colors.text, fontFamily, fontSize: 17, fontWeight: "700" },
  contactSub: { color: colors.textMuted, fontFamily, fontSize: 13, marginTop: 1 },
  peopleScroll: { flexGrow: 0, maxHeight: 52 },
  peopleRow: { paddingHorizontal: 16, paddingBottom: 10, gap: 8, alignItems: "center" },
  personPill: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  personPillActive: { backgroundColor: colors.hero, borderColor: colors.hero },
  personDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  personInitial: { color: colors.primary, fontFamily, fontSize: 13, fontWeight: "700" },
  personName: { color: colors.text, fontFamily, fontSize: 14, fontWeight: "600", maxWidth: 110 },
  thread: { paddingHorizontal: 16, paddingVertical: 8, gap: 10 },
  stamp: { alignSelf: "center", color: colors.textMuted, fontFamily, fontSize: 12, fontWeight: "600", marginBottom: 4 },
  botRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, maxWidth: "88%" },
  botAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  botBubble: { flexShrink: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  questionCount: { color: colors.primary, fontFamily, fontSize: 13, fontWeight: "600", marginBottom: 2 },
  cardWide: { maxWidth: 560 },
  botText: { color: colors.text, fontFamily, fontSize: 15, lineHeight: 22 },
  mineRow: { alignItems: "flex-end" },
  mineBubble: { maxWidth: "82%", backgroundColor: colors.hero, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  mineText: { color: "#FFFFFF", fontFamily, fontSize: 15, lineHeight: 22 },
  sentImage: { width: 200, height: 150, borderRadius: 14, marginBottom: 8, backgroundColor: colors.primaryLight },
  typing: { flexDirection: "row", alignItems: "center", gap: 10 },
  loginButton: { backgroundColor: colors.hero, borderRadius: 14, paddingVertical: 12, alignItems: "center" },
  loginButtonText: { color: "#FFFFFF", fontFamily, fontSize: 15, fontWeight: "700" },
  cards: { flexDirection: "row", gap: 10, marginLeft: 36 },
  startCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 14, gap: 12 },
  startTitle: { color: colors.text, fontFamily, fontSize: 15, fontWeight: "700" },
  startSub: { color: colors.textMuted, fontFamily, fontSize: 12, marginTop: 2 },
  sectionLabel: { marginLeft: 36, marginTop: 4, color: colors.textMuted, fontFamily, fontSize: 12, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  vitalGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, marginLeft: 36 },
  vitalEmpty: { opacity: 0.75 },
  vitalTile: { width: "32%", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  vitalHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  vitalName: { color: colors.textMuted, fontFamily, fontSize: 12 },
  vitalValue: { color: colors.text, fontFamily, fontSize: 19, fontWeight: "700", marginTop: 3 },
  vitalUnit: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  vitalWhen: { color: colors.textMuted, fontFamily, fontSize: 11, marginTop: 1 },
  attach: { backgroundColor: "rgba(255,255,255,0.14)", borderWidth: 1, borderColor: "rgba(255,255,255,0.25)", borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, minWidth: 190 },
  attachLabel: { color: "rgba(255,255,255,0.8)", fontFamily, fontSize: 12 },
  attachValue: { color: "#FFFFFF", fontFamily, fontSize: 19, fontWeight: "700", marginTop: 2 },
  intensityBox: { marginHorizontal: 12, marginBottom: 8, padding: 12, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  intensityHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, minHeight: 22 },
  intensityTitle: { color: colors.text, fontFamily, fontSize: 13, fontWeight: "700" },
  optional: { color: colors.textMuted, fontFamily, fontSize: 12 },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  seg: { flexDirection: "row", gap: 6 },
  segItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 9, borderRadius: 13, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  segOn: { backgroundColor: colors.hero, borderColor: colors.hero },
  segDot: { width: 8, height: 8, borderRadius: 4 },
  segText: { color: colors.text, fontFamily, fontSize: 13.5, fontWeight: "700" },
  chipScroll: { flexGrow: 0, maxHeight: 56 },
  chipRow: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: "center" },
  chip: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface },
  chipGo: { backgroundColor: colors.hero, borderColor: colors.hero },
  chipText: { color: colors.primary, fontFamily, fontSize: 14, fontWeight: "700" },
  attachMenu: { marginHorizontal: 16, marginBottom: 8, padding: 8, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 2, alignSelf: "flex-start" },
  attachItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingHorizontal: 8, paddingRight: 18 },
  attachText: { color: colors.text, fontFamily, fontSize: 15, fontWeight: "600" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginHorizontal: 12, marginBottom: 8, padding: 6, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  clip: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, minHeight: INPUT_MIN, maxHeight: INPUT_MAX, paddingVertical: 9, paddingHorizontal: 4, color: colors.text, fontFamily, fontSize: 16, outlineStyle: "none" },
  sendButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.hero, alignItems: "center", justifyContent: "center" }
});
