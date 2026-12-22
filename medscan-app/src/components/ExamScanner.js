// Full screen "Escanear papel": each photo becomes a straight, clean page and
// the pages become one PDF. Dark in both themes, like ExamViewer.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Path, Polygon } from "react-native-svg";
import { fontFamily } from "../constants/theme";
import { useDesktop } from "../utils/responsive";
import { MAX_PHOTOS } from "../utils/examFiles";
import { chooseFiles } from "../utils/examUpload";
import { forgetScans, openScan, processScan, scansToPdf } from "../utils/examScan";
import { FULL_PAGE, SCAN_MODES, validCorners } from "../utils/scanImage";

const INK = "#071512", SOFT = "#A9BFB9", MINT = "#80E2C4", LOUPE = 116;
const CORNER_NAMES = ["superior esquerdo", "superior direito", "inferior direito", "inferior esquerdo"];

function Tool({ icon, label, onPress, disabled, color = "#FFFFFF" }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.tool, disabled && { opacity: 0.35 }]}><MaterialCommunityIcons name={icon} size={22} color={color} /><Text numberOfLines={1} style={[styles.toolText, { color }]}>{label}</Text></TouchableOpacity>;
}
function Action({ title, icon, onPress, disabled, soft, grow = 1 }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action, { flexGrow: grow }, soft && styles.soft, disabled && { opacity: 0.45 }]}>{icon ? <MaterialCommunityIcons name={icon} size={19} color={soft ? "#FFFFFF" : INK} /> : null}<Text style={[styles.actionText, soft && { color: "#FFFFFF" }]}>{title}</Text></TouchableOpacity>;
}

// Largest size that fits the space left on the screen.
function fitIn(box, width, height, margin) {
  if (!box) return null;
  const scale = Math.min((box.width - margin * 2) / width, (box.height - margin * 2) / height);
  return scale > 0 ? { width: width * scale, height: height * scale } : null;
}

// The four corners over the photo. The nearest one follows the finger from
// anywhere, so the finger never covers it, and a loupe shows the exact spot.
function Corners({ page, corners, onChange }) {
  const [box, setBox] = useState(null);
  const [active, setActive] = useState(null);
  const drag = useRef(null);
  const fit = fitIn(box, page.photoWidth, page.photoHeight, 26);
  const place = (index, point) => {
    const next = corners.map((corner, at) => at === index ? { x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) } : corner);
    if (validCorners(next)) onChange(next);
  };
  const down = event => {
    if (!fit) return;
    const { clientX, clientY, pointerId } = event.nativeEvent, area = event.currentTarget.getBoundingClientRect();
    const left = area.left + (area.width - fit.width) / 2, top = area.top + (area.height - fit.height) / 2;
    const gaps = corners.map(corner => Math.hypot(left + corner.x * fit.width - clientX, top + corner.y * fit.height - clientY));
    const index = gaps.indexOf(Math.min(...gaps));
    drag.current = { index, pointerId, x: corners[index].x - clientX / fit.width, y: corners[index].y - clientY / fit.height };
    event.currentTarget.setPointerCapture?.(pointerId);
    setActive(index);
  };
  const move = event => {
    const current = drag.current, { clientX, clientY, pointerId } = event.nativeEvent;
    if (current && current.pointerId === pointerId) place(current.index, { x: clientX / fit.width + current.x, y: clientY / fit.height + current.y });
  };
  const up = () => { drag.current = null; setActive(null); };
  const key = index => event => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.nativeEvent.key];
    if (!step) return;
    event.preventDefault();
    place(index, { x: corners[index].x + step[0] * 0.005, y: corners[index].y + step[1] * 0.005 });
  };
  const at = fit && corners.map(corner => ({ x: corner.x * fit.width, y: corner.y * fit.height }));
  const shape = at?.map(point => `${point.x},${point.y}`).join(" ");
  const spot = active == null || !at ? null : at[active], zoom = 2.5;
  return <View onLayout={event => setBox(event.nativeEvent.layout)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={styles.crop}>
    {fit ? <View style={fit}>
      <Image source={{ uri: page.photoUrl }} accessibilityLabel="Foto do papel" style={[fit, { pointerEvents: "none" }]} />
      <Svg width={fit.width} height={fit.height} style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
        <Path fillRule="evenodd" fill="rgba(7,21,18,0.62)" d={`M0 0H${fit.width}V${fit.height}H0Z M${at.map(point => `${point.x} ${point.y}`).join("L")}Z`} />
        <Polygon points={shape} fill="none" stroke={MINT} strokeWidth={2.5} strokeLinejoin="round" />
      </Svg>
      {at.map((point, index) => <View key={index} tabIndex={0} accessibilityLabel={`Canto ${CORNER_NAMES[index]}. Use as setas para mover.`} onKeyDown={key(index)} style={[styles.handle, { left: point.x - 14, top: point.y - 14 }, active === index && { backgroundColor: MINT }]} />)}
      {spot ? <View style={[styles.loupe, spot.x < fit.width / 2 ? { right: 0 } : { left: 0 }]}>
        <Image source={{ uri: page.photoUrl }} style={{ position: "absolute", width: fit.width * zoom, height: fit.height * zoom, left: LOUPE / 2 - 2 - spot.x * zoom, top: LOUPE / 2 - 2 - spot.y * zoom }} />
        <View style={styles.crossV} /><View style={styles.crossH} />
      </View> : null}
    </View> : null}
  </View>;
}

function Preview({ page, busy }) {
  const [box, setBox] = useState(null);
  const fit = fitIn(box, page.width || page.photoWidth, page.height || page.photoHeight, 18);
  return <View onLayout={event => setBox(event.nativeEvent.layout)} style={styles.stage}>
    {fit ? <Image source={{ uri: page.url || page.photoUrl }} accessibilityLabel="Página pronta" style={[fit, { borderRadius: 4 }, busy && { opacity: 0.4 }]} /> : null}
    {busy ? <ActivityIndicator size="large" color={MINT} style={StyleSheet.absoluteFill} /> : null}
  </View>;
}

// files: the photos that opened the scanner. Hidden (not unmounted) while the
// form is open, so going back to it does not lose the pages.
export default function ExamScanner({ visible, files, onClose, onDone }) {
  const desktop = useDesktop();
  const [pages, setPages] = useState([]);
  const [index, setIndex] = useState(0);
  const [cropping, setCropping] = useState(null);
  const [busy, setBusy] = useState("open");
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const kept = useRef([]), alive = useRef(true);
  kept.current = pages;
  const page = pages[index];

  useEffect(() => { alive.current = true; add(files); return () => { alive.current = false; forgetScans(kept.current); }; }, []);

  async function add(chosen) {
    if (!chosen.length) return;
    setBusy("open"); setError(""); setLeaving(false);
    const room = MAX_PHOTOS - kept.current.length, list = [...kept.current];
    let problem = chosen.length > room ? `Um exame vai até ${MAX_PHOTOS} páginas. As que passaram ficaram de fora.` : "", unsure = null;
    for (const file of chosen.slice(0, room)) {
      try {
        const opened = await processScan(await openScan(file));
        if (!alive.current) { forgetScans([opened]); return; }
        list.push(opened);
        if (!opened.found && !unsure) unsure = opened;
        kept.current = [...list];
        setPages([...list]); setIndex(list.length - 1);
      } catch (failure) { problem = failure.message || "Não foi possível abrir essa foto."; }
    }
    if (!alive.current) return;
    // A single photo without clear borders goes straight to the corners.
    if (unsure && chosen.length === 1) setCropping(unsure.corners);
    setError(problem); setBusy("");
  }
  async function pick(kind) {
    setError("");
    try { await add(await chooseFiles(kind)); } catch (failure) { setError(failure.message); setBusy(""); }
  }
  async function change(changes) {
    setBusy("page"); setError("");
    try {
      const updated = await processScan({ ...page, ...changes });
      if (!alive.current) { forgetScans([updated]); return; }
      setPages(list => list.map(item => item.id === updated.id ? updated : item));
      setCropping(null);
    } catch (failure) { setError(failure.message || "Não foi possível preparar a página."); }
    finally { if (alive.current) setBusy(""); }
  }
  function remove() {
    forgetScans([page]);
    const list = pages.filter(item => item.id !== page.id);
    setPages(list); setIndex(Math.max(0, Math.min(index, list.length - 1))); setError("");
  }
  function reorder(step) {
    const list = [...pages]; [list[index], list[index + step]] = [list[index + step], list[index]];
    setPages(list); setIndex(index + step);
  }
  async function finish() {
    setBusy("pdf"); setError("");
    try { const prepared = await scansToPdf(pages); if (alive.current) onDone(prepared); }
    catch (failure) { setError(failure.message || "Não foi possível criar o PDF. Tente de novo."); }
    finally { if (alive.current) setBusy(""); }
  }
  const close = () => cropping ? setCropping(null) : pages.length && !leaving ? setLeaving(true) : onClose();

  const working = Boolean(busy), full = pages.length >= MAX_PHOTOS;
  const count = `${pages.length} ${pages.length === 1 ? "página" : "páginas"}`;
  const subtitle = cropping ? (page?.found ? "Arraste os cantos até a borda da folha" : "Não achei as bordas da folha. Arraste os cantos.") : page ? `Página ${index + 1} de ${pages.length}` : "";

  return <Modal visible={visible} animationType="fade" onRequestClose={() => !working && close()}>
    <SafeAreaView style={{ flex: 1, backgroundColor: INK }} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.top}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={cropping ? "Voltar à página" : "Fechar"} disabled={busy === "pdf"} onPress={close} style={styles.glass}><MaterialCommunityIcons name={cropping ? "arrow-left" : "close"} size={21} color="#FFFFFF" /></TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={styles.title}>{cropping ? "Ajustar cantos" : "Escanear papel"}</Text>{subtitle ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{subtitle}</Text> : null}</View>
      </View>

      {cropping && page ? <>
        <Corners key={page.id} page={page} corners={cropping} onChange={setCropping} />
        <View style={[styles.bottom, desktop && styles.narrow]}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}><Action title="Foto inteira" icon="fullscreen" soft disabled={working} onPress={() => setCropping(FULL_PAGE)} /><Action title={working ? "Preparando…" : "Usar recorte"} icon="check" disabled={working} onPress={() => change({ corners: cropping, found: true })} /></View>
        </View>
      </> : <>
        {page ? <Preview page={page} busy={working} /> : <View style={[styles.stage, { gap: 14, padding: 28 }]}>{working ? <><ActivityIndicator size="large" color={MINT} /><Text style={styles.muted}>Procurando a folha na foto…</Text></> : <><MaterialCommunityIcons name="file-document-outline" size={44} color={SOFT} /><Text style={[styles.muted, { textAlign: "center" }]}>Nenhuma página. Tire uma foto da folha inteira, em um lugar claro e sobre uma mesa mais escura que o papel.</Text></>}</View>}
        <View style={[styles.bottom, desktop && styles.narrow]}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {leaving ? <>
            <Text accessibilityRole="alert" style={[styles.title, { textAlign: "center" }]}>Descartar {count}?</Text>
            <View style={styles.actions}><Action title="Continuar" soft onPress={() => setLeaving(false)} /><Action title="Descartar" icon="trash-can-outline" onPress={onClose} /></View>
          </> : <>
            {page ? <>
              <View style={styles.modes}>{SCAN_MODES.map(mode => { const selected = page.mode === mode.id; return <TouchableOpacity key={mode.id} accessibilityRole="button" accessibilityState={{ selected }} disabled={working} onPress={() => !selected && change({ mode: mode.id })} style={[styles.mode, selected && { backgroundColor: "#FFFFFF" }]}><Text style={[styles.modeText, selected && { color: INK }]}>{mode.label}</Text></TouchableOpacity>; })}</View>
              <View style={styles.tools}>
                <Tool icon="crop" label="Cantos" disabled={working} onPress={() => { setError(""); setCropping(page.corners); }} />
                <Tool icon="rotate-right" label="Girar" disabled={working} onPress={() => change({ turns: (page.turns + 1) % 4 })} />
                {pages.length > 1 ? <><Tool icon="arrow-left" label="Antes" disabled={working || index === 0} onPress={() => reorder(-1)} /><Tool icon="arrow-right" label="Depois" disabled={working || index === pages.length - 1} onPress={() => reorder(1)} /></> : null}
                <Tool icon="trash-can-outline" label="Tirar" color="#FF9C9C" disabled={working} onPress={remove} />
              </View>
              {pages.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.strip}>{pages.map((item, at) => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={`Ver página ${at + 1}`} accessibilityState={{ selected: at === index }} disabled={working} onPress={() => setIndex(at)} style={[styles.mini, at === index && { borderColor: MINT }]}><Image source={{ uri: item.url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /><Text style={styles.miniNumber}>{at + 1}</Text></TouchableOpacity>)}</ScrollView> : null}
            </> : null}
            <View style={styles.actions}>
              <Action title={pages.length ? "Outra página" : "Tirar foto"} icon="camera-plus-outline" soft={pages.length > 0} disabled={working || full} onPress={() => pick("camera")} />
              {pages.length ? null : <Action title="Galeria" icon="image-multiple-outline" soft disabled={working} onPress={() => pick("gallery")} />}
              {pages.length ? <Action title={busy === "pdf" ? "Criando…" : "Criar PDF"} icon="file-pdf-box" disabled={working} onPress={finish} /> : null}
            </View>
            {pages.length ? <TouchableOpacity accessibilityRole="button" disabled={working || full} onPress={() => pick("gallery")} style={styles.link}><Text style={styles.linkText}>{full ? `Limite de ${MAX_PHOTOS} páginas` : "Juntar foto da galeria"}</Text></TouchableOpacity> : null}
          </>}
        </View>
      </>}
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  glass: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" },
  title: { fontFamily, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
  muted: { fontFamily, fontSize: 13, lineHeight: 19, color: SOFT },
  error: { fontFamily, fontSize: 13.5, lineHeight: 19, color: "#FFC9A8", textAlign: "center" },
  stage: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center" },
  crop: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", touchAction: "none", userSelect: "none", cursor: "grab" },
  handle: { position: "absolute", width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: MINT, backgroundColor: "rgba(7,21,18,0.55)" },
  loupe: { position: "absolute", top: 0, width: LOUPE, height: LOUPE, borderRadius: LOUPE / 2, borderWidth: 2, borderColor: "#FFFFFF", overflow: "hidden", backgroundColor: INK, pointerEvents: "none" },
  crossV: { position: "absolute", left: LOUPE / 2 - 2.5, top: LOUPE / 2 - 14, width: 1.5, height: 24, backgroundColor: MINT },
  crossH: { position: "absolute", top: LOUPE / 2 - 2.5, left: LOUPE / 2 - 14, height: 1.5, width: 24, backgroundColor: MINT },
  bottom: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 12 },
  narrow: { width: "100%", maxWidth: 560, alignSelf: "center" },
  modes: { flexDirection: "row", padding: 3, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)" },
  mode: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  modeText: { fontFamily, fontSize: 13, fontWeight: "600", color: "#FFFFFF", textAlign: "center" },
  tools: { flexDirection: "row", justifyContent: "space-around" },
  tool: { minWidth: 58, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 3 },
  toolText: { fontFamily, fontSize: 12.5, fontWeight: "500" },
  strip: { gap: 10, paddingVertical: 2 },
  mini: { width: 48, height: 64, borderRadius: 8, borderWidth: 2, borderColor: "transparent", overflow: "hidden", backgroundColor: "#FFFFFF" },
  miniNumber: { position: "absolute", right: 3, bottom: 3, minWidth: 18, textAlign: "center", borderRadius: 9, overflow: "hidden", fontFamily, fontSize: 12, fontWeight: "700", color: "#FFFFFF", backgroundColor: "rgba(7,21,18,0.78)" },
  actions: { flexDirection: "row", gap: 10 },
  action: { flexBasis: 0, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, paddingHorizontal: 10, backgroundColor: MINT },
  soft: { backgroundColor: "rgba(255,255,255,0.14)" },
  actionText: { fontFamily, fontSize: 15.5, fontWeight: "700", color: INK },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: -6 },
  linkText: { fontFamily, fontSize: 14, fontWeight: "600", color: MINT }
});
