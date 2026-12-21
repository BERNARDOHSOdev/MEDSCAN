// Full screen reader for one exam (PDF pages or photos) and the side by side
// comparison with the previous one. Dark in both themes, like a photo viewer.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { useDesktop } from "../utils/responsive";
import { longDay } from "../utils/healthDates";
import { formatNumber, referenceLabel } from "../utils/labCatalog";
import { compareExams, formatLabel, sizeLabel, typeLabel } from "../utils/examFiles";
import { isPasswordError, openPdf, renderPdfPage } from "../utils/pdf";
import { saveBlob } from "../utils/examUpload";
import { fetchExamPart, ownSource, useNearScreen } from "./ExamImage";
import { ErrorText, PrimaryButton } from "./HealthUi";

const INK = "#071512", SOFT = "#A9BFB9", PAPER = 1.414;

function Glass({ icon, label, onPress, disabled }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[glass, disabled && { opacity: 0.35 }]}><MaterialCommunityIcons name={icon} size={21} color="#FFFFFF" /></TouchableOpacity>;
}
const glass = { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" };

// Loads the exam as a list of pages: photos ready to show, or an open PDF.
function useExamPages(file, source, attempt) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let active = true, pdf = null; const urls = [];
    setState({ loading: true });
    (async () => {
      if (file.format === "photo") {
        for (let index = 0; index < file.files; index += 1) {
          const url = URL.createObjectURL(await fetchExamPart(source, file, index));
          if (!active) { URL.revokeObjectURL(url); return; }
          urls.push(url);
          setState({ photos: [...urls], loading: index + 1 < file.files });
        }
        return;
      }
      const blob = await fetchExamPart(source, file, 0);
      if (!active) return;
      pdf = await openPdf(blob);
      if (active) setState({ pdf }); else pdf.loadingTask.destroy();
    })().catch(error => active && setState({ error: isPasswordError(error) ? "Este PDF tem senha. Baixe o arquivo para abrir com a senha do laboratório." : "Não foi possível mostrar o exame. Tente de novo ou baixe o arquivo." }));
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); pdf?.loadingTask.destroy(); };
  }, [file._id, attempt]);
  return state;
}

function Photo({ uri, width, label }) {
  const [ratio, setRatio] = useState(PAPER);
  useEffect(() => { let active = true; Image.getSize(uri, (w, h) => active && w && setRatio(h / w), () => {}); return () => { active = false; }; }, [uri]);
  return <Image source={{ uri }} accessibilityLabel={label} style={{ width, height: width * ratio, borderRadius: 6, backgroundColor: "#10231F" }} resizeMode="contain" />;
}

function PdfPage({ pdf, number, width, label }) {
  const [ref, near] = useNearScreen("900px");
  const [page, setPage] = useState(null);
  useEffect(() => {
    if (!near) return undefined;
    let active = true, url = null;
    renderPdfPage(pdf, number, 1500).then(canvas => canvas.toBlob(blob => {
      if (!active || !blob) return;
      url = URL.createObjectURL(blob);
      setPage({ url, ratio: canvas.height / canvas.width });
    }, "image/jpeg", 0.9)).catch(() => active && setPage({ failed: true }));
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [near, pdf, number]);
  const height = width * (page?.ratio || PAPER);
  return <View ref={ref} style={{ width, height, borderRadius: 6, overflow: "hidden", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
    {page?.url ? <Image source={{ uri: page.url }} accessibilityLabel={label} style={{ width, height }} /> : page?.failed ? <Text style={{ fontFamily, color: "#5E716B" }}>Página {number} indisponível</Text> : <ActivityIndicator color="#0F7A66" />}
  </View>;
}

function Pages({ file, source, width, attempt = 0, onRetry }) {
  const { pdf, photos, loading, error } = useExamPages(file, source, attempt);
  if (error) return <View style={{ width, maxWidth: "100%", paddingVertical: 40, gap: 14, alignItems: "center" }}><MaterialCommunityIcons name="file-alert-outline" size={40} color={SOFT} /><Text accessibilityRole="alert" style={{ fontFamily, fontSize: 14, lineHeight: 20, color: "#FFFFFF", textAlign: "center" }}>{error}</Text>{onRetry ? <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontFamily, fontWeight: "700", color: "#80E2C4" }}>Tentar de novo</Text></TouchableOpacity> : null}</View>;
  return <>
    {photos?.map((uri, index) => <Photo key={uri} uri={uri} width={width} label={`${file.name}, foto ${index + 1}`} />)}
    {pdf ? Array.from({ length: pdf.numPages }, (_, index) => <PdfPage key={index} pdf={pdf} number={index + 1} width={width} label={`${file.name}, página ${index + 1}`} />) : null}
    {loading ? <ActivityIndicator color="#FFFFFF" style={{ paddingVertical: 60 }} /> : null}
  </>;
}

function Stage({ file, source }) {
  const [box, setBox] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setZoom(1), [file._id]);
  // Starts with the page readable across a phone, or whole on a computer.
  const fit = box ? Math.max(120, Math.min(box.width - 32, box.width < 600 ? box.width - 32 : (box.height - 24) / PAPER * 1.25, 1000)) : 0;
  return <View style={{ flex: 1, minHeight: 0 }}>
    <View onLayout={event => setBox(event.nativeEvent.layout)} style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
      {fit ? <View style={{ minWidth: "100%", width: "max-content", minHeight: "100%", alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 8 }}><Pages file={file} source={source} width={fit * zoom} attempt={attempt} onRetry={() => setAttempt(value => value + 1)} /></View> : null}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 8 }}>
      <Glass icon="magnify-minus-outline" label="Diminuir" disabled={zoom <= 0.5} onPress={() => setZoom(value => Math.max(0.5, value - 0.25))} />
      <Text style={{ fontFamily, fontSize: 13, color: SOFT, minWidth: 110, textAlign: "center" }}>{Math.round(zoom * 100)}%{file.pageCount > 1 ? ` · ${file.pageCount} páginas` : ""}</Text>
      <Glass icon="magnify-plus-outline" label="Aumentar" disabled={zoom >= 3} onPress={() => setZoom(value => Math.min(3, value + 0.25))} />
    </View>
  </View>;
}

function Compare({ before, now, source }) {
  const { colors, styles } = useAppTheme(createStyles);
  const { width } = useWindowDimensions();
  const rows = compareExams(before, now);
  const pageWidth = Math.min(480, (width - 28 - 10) / 2);
  return <ScrollView contentContainerStyle={{ padding: 14, gap: 16, alignItems: "center", paddingBottom: 40 }}>
    {rows.length ? <View style={styles.table}>{rows.map((row, index) => <View key={row.key} style={[styles.tableRow, index > 0 && styles.divider]}>
      <View style={{ flex: 1, gap: 2 }}><Text style={styles.itemTitle}>{row.name}</Text><Text style={styles.muted}>{!row.sameUnit ? "Unidades diferentes, sem comparação" : row.change === 0 ? "Igual ao anterior" : `${row.change > 0 ? "Subiu" : "Caiu"} ${formatNumber(Math.abs(row.change))} ${row.unit}`}{row.referenceMin != null || row.referenceMax != null ? ` · referência ${referenceLabel(row.referenceMin, row.referenceMax)}` : ""}</Text></View>
      <Text style={styles.value}>{formatNumber(row.before)} <MaterialCommunityIcons name="arrow-right" size={14} color={colors.textMuted} /> {formatNumber(row.now)} <Text style={styles.unit}>{row.unit}</Text></Text>
    </View>)}</View> : <Text style={[styles.onDark, { textAlign: "center", maxWidth: 520 }]}>Lance os valores dos dois exames para ver aqui o que subiu e o que caiu.</Text>}
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>{[["Antes", before], ["Agora", now]].map(([label, file]) => <View key={label} style={{ width: pageWidth, gap: 8 }}>
      <View><Text style={{ fontFamily, fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>{label}</Text><Text style={styles.onDark}>{longDay(file.date)}</Text></View>
      <Pages file={file} source={source} width={pageWidth} />
    </View>)}</View>
    <Text style={[styles.onDark, { textAlign: "center", maxWidth: 520 }]}>Uma mudança entre resultados não indica, sozinha, um problema de saúde. Leve os laudos à consulta.</Text>
  </ScrollView>;
}

// actions (own account only): { onShare, onEdit, onDelete, onValues }.
export default function ExamViewer({ file, previous, personName, source = ownSource, onClose, onStep, actions }) {
  const { colors, styles } = useAppTheme(createStyles);
  const desktop = useDesktop();
  const { height } = useWindowDimensions();
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const current = useRef(null);
  current.current = { onStep, comparing };
  useEffect(() => { setComparing(false); setError(""); setConfirming(false); }, [file?._id]);
  useEffect(() => {
    if (!file || typeof window === "undefined" || !window.addEventListener) return undefined;
    const key = event => { const { onStep: step, comparing: comparison } = current.current; if (comparison || !step) return; if (event.key === "ArrowLeft") step(-1); if (event.key === "ArrowRight") step(1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [Boolean(file)]);
  if (!file) return null;

  async function download() {
    setBusy("download"); setError("");
    try {
      const extension = { "application/pdf": "pdf", "image/png": "png", "image/webp": "webp" };
      const base = `${file.date}-${file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}`;
      for (let index = 0; index < file.files; index += 1) {
        const blob = await fetchExamPart(source, file, index);
        saveBlob(blob, `${base}${file.files > 1 ? `-${index + 1}` : ""}.${extension[blob.type] || "jpg"}`);
      }
    } catch { setError("Não foi possível baixar. Tente de novo."); }
    finally { setBusy(""); }
  }
  async function remove() {
    setBusy("delete"); setError("");
    try { await actions.onDelete(file); } catch (failure) { setError(failure.response?.data?.message || "Não foi possível apagar. Tente de novo."); }
    finally { setBusy(""); }
  }

  const action = (icon, label, onPress, color = colors.primary) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label} disabled={Boolean(busy)} onPress={onPress} style={styles.action}>
    <View style={[styles.actionIcon, { backgroundColor: `${color}1F` }]}>{busy === "download" && icon === "download" ? <ActivityIndicator color={color} /> : <MaterialCommunityIcons name={icon} size={21} color={color} />}</View>
    <Text style={styles.actionText}>{label}</Text>
  </TouchableOpacity>;
  const fact = (label, value) => <View style={styles.fact}><Text style={styles.muted}>{label}</Text><Text style={styles.factValue}>{value}</Text></View>;
  const results = file.results || [];

  const panel = <ScrollView style={[styles.panel, desktop ? styles.panelDesktop : { maxHeight: height * 0.44 }]} contentContainerStyle={styles.panelBody}>
    {confirming ? <View style={{ gap: 10 }}>
      <Text style={styles.heading}>Apagar este exame?</Text>
      <Text style={styles.muted}>O arquivo é apagado de vez e não dá para desfazer.{results.length ? " Os valores que você lançou continuam em Resultados." : ""}</Text>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton title="Apagar exame" color={colors.danger} loading={busy === "delete"} onPress={remove} />
      <PrimaryButton title="Cancelar" variant="soft" disabled={Boolean(busy)} onPress={() => { setConfirming(false); setError(""); }} />
    </View> : <>
      <View style={styles.actions}>
        {action("download", "Baixar", download)}
        {actions ? <>{action("stethoscope", "Médico", () => actions.onShare(file))}{action("pencil-outline", "Editar", () => actions.onEdit(file))}{action("trash-can-outline", "Apagar", () => setConfirming(true), colors.danger)}</> : null}
      </View>
      <ErrorText>{error}</ErrorText>
      {actions ? <>
        <Text style={styles.heading}>Resultados deste exame</Text>
        {results.length ? <View style={styles.values}>{results.map((result, index) => <View key={result._id} style={[styles.tableRow, index > 0 && styles.divider]}>
          <View style={{ flex: 1 }}><Text style={styles.itemTitle}>{result.name}</Text>{result.referenceMin != null || result.referenceMax != null ? <Text style={styles.muted}>Referência: {referenceLabel(result.referenceMin, result.referenceMax)}</Text> : null}</View>
          <Text style={styles.value}>{formatNumber(result.value)} <Text style={styles.unit}>{result.unit}</Text></Text>
        </View>)}</View> : <Text style={styles.muted}>Nenhum valor lançado. Se o laudo tem números, digite aqui para acompanhar a evolução.</Text>}
        {previous ? <PrimaryButton title={`Comparar com ${longDay(previous.date)}`} icon="compare" onPress={() => setComparing(true)} /> : null}
        <PrimaryButton title={results.length ? "Lançar mais valores" : "Lançar valores"} icon="plus" variant="soft" onPress={() => actions.onValues(file)} />
      </> : null}
      <Text style={styles.heading}>Sobre o arquivo</Text>
      {personName ? fact("Pessoa", personName) : null}
      {fact("Tipo", typeLabel(file.type))}
      {fact("Laboratório", file.lab || "Não informado")}
      {fact("Formato", `${formatLabel(file)}${file.bytes ? `, ${sizeLabel(file.bytes)}` : ""}`)}
    </>}
  </ScrollView>;

  return <Modal visible animationType="fade" onRequestClose={() => comparing ? setComparing(false) : onClose()}>
    <SafeAreaView style={{ flex: 1, backgroundColor: INK }} edges={["top", "left", "right"]}>
      <View style={styles.top}>
        <Glass icon={comparing ? "arrow-left" : "close"} label={comparing ? "Voltar ao exame" : "Fechar"} onPress={() => comparing ? setComparing(false) : onClose()} />
        <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{file.name}</Text><Text numberOfLines={1} style={styles.onDark}>{comparing ? "Antes e agora" : longDay(file.date)}{personName ? ` · ${personName}` : ""}</Text></View>
        {onStep && !comparing ? <><Glass icon="chevron-left" label="Exame anterior na lista" onPress={() => onStep(-1)} /><Glass icon="chevron-right" label="Próximo exame na lista" onPress={() => onStep(1)} /></> : null}
      </View>
      {comparing && previous ? <Compare before={previous} now={file} source={source} /> : <View style={{ flex: 1, minHeight: 0, flexDirection: desktop ? "row" : "column" }}><Stage file={file} source={source} />{panel}</View>}
    </SafeAreaView>
  </Modal>;
}

const createStyles = colors => StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  title: { fontFamily, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
  onDark: { fontFamily, fontSize: 13, lineHeight: 19, color: SOFT },
  panel: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  panelDesktop: { width: 380, height: "100%", borderTopRightRadius: 0 },
  panelBody: { padding: 18, paddingBottom: 30, gap: 10 },
  actions: { flexDirection: "row", justifyContent: "space-around" },
  action: { alignItems: "center", gap: 6, minWidth: 70, paddingVertical: 4 },
  actionIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  actionText: { fontFamily, fontSize: 13, fontWeight: "500", color: colors.text },
  heading: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text, marginTop: 6 },
  muted: { fontFamily, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  values: { borderWidth: 1, borderColor: colors.border, borderRadius: 18 },
  table: { width: "100%", maxWidth: 970, borderRadius: 22, backgroundColor: colors.surface },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderColor: colors.border },
  itemTitle: { fontFamily, fontSize: 14.5, fontWeight: "600", color: colors.text },
  value: { fontFamily, fontSize: 16, fontWeight: "700", color: colors.text },
  unit: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  fact: { flexDirection: "row", justifyContent: "space-between", gap: 14 },
  factValue: { flexShrink: 1, fontFamily, fontSize: 14, fontWeight: "500", color: colors.text, textAlign: "right" }
});
