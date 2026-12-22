// Drawings of the IMC: the scale with the adequate range, the evolution over
// the range, the pregnancy weight gain, and the card on Início.
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";
import { bandOf, bmiBands, bmiHistory, bmiPerson, bmiScale, bmiStage, comma, gainSentence, inPeriod, monthLabel, okRange, oneDecimal, pregnancyGain, rangeLabel, round1 } from "../utils/bmi";

export const BMI_ICON = "human-male-height";
export const bmiColors = isDark => ({ tint: isDark ? "#B3A3DB" : "#7D62B4", band: isDark ? "#14433A" : "#CDEBDF", bandInk: isDark ? "#92E8C7" : "#0E5A4A" });

// `onDark` is the version for the dark green hero.
export function BmiScale({ scale, value, onDark, labels }) {
  const { colors, isDark } = useAppTheme();
  const { min, max, ticks, ok } = scale;
  const at = number => Math.max(2, Math.min(98, (number - min) / (max - min) * 100));
  const edges = [min, ...ticks, max];
  const track = onDark ? "rgba(255,255,255,0.2)" : colors.border, ring = onDark ? "#0A2722" : colors.surface, knob = onDark ? "#FFFFFF" : colors.text;
  return <View accessible={false} style={{ paddingVertical: 6 }}>
    <View>
      <View style={{ flexDirection: "row", gap: 3 }}>{edges.slice(1).map((end, index) => <View key={end} style={{ flex: end - edges[index], height: onDark ? 12 : 9, borderRadius: 3, backgroundColor: index === ok ? (onDark ? "#7BE3C4" : isDark ? "#3DBE9C" : "#2FA88C") : track,
        ...(index === 0 ? { borderTopLeftRadius: 9, borderBottomLeftRadius: 9 } : null), ...(index === edges.length - 2 ? { borderTopRightRadius: 9, borderBottomRightRadius: 9 } : null) }} />)}</View>
      <View style={{ position: "absolute", top: onDark ? -7 : -8, left: `${at(value)}%`, marginLeft: -13, width: 26, height: 26, borderRadius: 13, backgroundColor: knob, padding: 2 }}>
        <View style={{ flex: 1, borderRadius: 11, backgroundColor: ring, padding: 5 }}><View style={{ flex: 1, borderRadius: 6, backgroundColor: knob }} /></View>
      </View>
    </View>
    {labels ? <View style={{ height: 20, marginTop: 11 }}>{ticks.map(tick => <Text key={tick} style={{ position: "absolute", left: `${at(tick)}%`, width: 50, marginLeft: -25, textAlign: "center", fontFamily, fontSize: 13, color: "rgba(255,255,255,0.88)" }}>{comma(tick)}</Text>)}</View> : null}
  </View>;
}

const dayLabel = time => new Date(time).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const HEIGHT = 190, TOP = 24, BOTTOM = 26, LEFT = 8, RIGHT = 14;

export function BmiChart({ history, person, stage, label }) {
  const { colors, isDark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const tone = bmiColors(isDark);
  const data = [...history].reverse(), start = data[0].time, end = data.at(-1).time, values = data.map(item => item.bmi);
  // The range moves with age for children, so it is sampled along the period.
  const range = okRange(person, stage, end) && Array.from({ length: 9 }, (_, index) => { const time = start + (end - start) * index / 8; return { time, range: okRange(person, stage, time) }; });
  const lows = range ? range.map(item => item.range[0]) : [], highs = range ? range.map(item => item.range[1]) : [];
  const low = Math.min(...values), high = Math.max(...values);
  // Keep the edge of the range closest to the line in view.
  const min = Math.min(low, ...(range && low < Math.min(...lows) + 1 ? lows : range ? [Math.min(...highs) - 1] : [])) - 0.8;
  const max = Math.max(high, ...(range && high > Math.min(...lows) ? highs : lows)) + 0.8;
  const x = time => end === start ? width / 2 : LEFT + (time - start) / (end - start) * (width - LEFT - RIGHT);
  const y = value => TOP + (max - value) / (max - min) * (HEIGHT - TOP - BOTTOM);
  const clamp = value => Math.max(min, Math.min(max, value));
  const text = { fontFamily, fontSize: 12.5 };
  const floor = range ? y(clamp(lows[0])) : 0, lastY = y(values.at(-1));
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
    {width ? <Svg width={width} height={HEIGHT} accessibilityLabel={label}>
      {range ? <Path fill={tone.band} d={`M${range.map(item => `${x(item.time)},${y(clamp(item.range[1]))}`).join("L")}L${[...range].reverse().map(item => `${x(item.time)},${y(clamp(item.range[0]))}`).join("L")}Z`} /> : null}
      {range && floor - y(clamp(highs[0])) > 22 ? <SvgText x={LEFT + 8} y={floor - 8} fill={tone.bandInk} {...text}>Faixa adequada</SvgText> : null}
      <Polyline points={data.map(item => `${x(item.time).toFixed(1)},${y(item.bmi).toFixed(1)}`).join(" ")} fill="none" stroke={colors.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {data.length <= 24 ? data.slice(0, -1).map(item => <Circle key={item.time} cx={x(item.time)} cy={y(item.bmi)} r={3.5} fill={colors.primary} />) : null}
      <Circle cx={x(end)} cy={lastY} r={7} fill={colors.primary} stroke={colors.surface} strokeWidth={3} />
      <SvgText x={LEFT - 6} y={y(values[0]) - 11} fill={colors.text} {...text}>{oneDecimal(values[0])}</SvgText>
      <SvgText x={width} y={lastY - 13} textAnchor="end" fill={colors.text} {...text} fontSize={14} fontWeight="700">{oneDecimal(values.at(-1))}</SvgText>
      <SvgText x={0} y={HEIGHT - 5} fill={colors.textMuted} {...text}>{dayLabel(start)}</SvgText>
      <SvgText x={width} y={HEIGHT - 5} textAnchor="end" fill={colors.textMuted} {...text}>{dayLabel(end)}</SvgText>
    </Svg> : null}
  </View>;
}

export function GainChart({ gain, label }) {
  const { colors, isDark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const tone = bmiColors(isDark), weeks = [13, 27, 40];
  const data = [...gain.history].reverse(), values = data.map(item => item.gain);
  const min = Math.min(-3.5, ...values.map(value => value - 1)), max = Math.max(14, ...values.map(value => value + 2));
  const x = week => 8 + week / 44 * (width - 16), y = value => 8 + (max - value) / (max - min) * (HEIGHT - 8 - BOTTOM);
  const text = { fontFamily, fontSize: 12.5 }, last = data.at(-1);
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
    {width ? <Svg width={width} height={HEIGHT} accessibilityLabel={label}>
      {weeks.map((week, index) => { const [low, high] = gain.targets[index]; const top = y(high), size = Math.max(8, y(low) - top); return <React.Fragment key={week}>
        <Rect x={x(week) - 13} y={top} width={26} height={size} rx={7} fill={tone.band} />
        <SvgText x={x(week)} y={index === 2 ? top - 7 : top + size + 15} textAnchor="middle" fill={tone.bandInk} {...text}>{rangeLabel([low, high])}</SvgText>
        <SvgText x={x(week)} y={HEIGHT - 4} textAnchor="middle" fill={colors.textMuted} {...text}>{`${week} sem`}</SvgText>
      </React.Fragment>; })}
      {data.length > 1 ? <Polyline points={data.map(item => `${x(item.week)},${y(item.gain)}`).join(" ")} fill="none" stroke={colors.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" /> : null}
      {data.slice(0, -1).map(item => <Circle key={item.time} cx={x(item.week)} cy={y(item.gain)} r={3.5} fill={colors.primary} />)}
      {last ? <><Circle cx={x(last.week)} cy={y(last.gain)} r={7} fill={colors.primary} stroke={colors.surface} strokeWidth={3} />
        <SvgText x={x(last.week) - (last.week > 6 ? 11 : -11)} y={y(last.gain) - 9} textAnchor={last.week > 6 ? "end" : "start"} fill={colors.text} {...text} fontSize={14} fontWeight="700">{gainLabel(last.gain)}</SvgText></> : null}
    </Svg> : null}
  </View>;
}

export const gainLabel = value => `${value < 0 ? "−" : "+"}${oneDecimal(value)}`;

// Início card. `user` comes from /profile, so it always has the current height.
export function BmiCard({ user, records, onPress, signedIn }) {
  const { colors, styles, isDark } = useAppTheme(createStyles);
  const tone = bmiColors(isDark), person = bmiPerson(user || {}), stage = bmiStage(person);
  let big = null, tag = null, scale = null, note = "Informe sua altura para ver o IMC.";
  if (!signedIn) note = "Entre para calcular com o seu peso e a sua altura.";
  else if (stage.kind === "toddler") note = "Até os 5 anos, acompanhe pela Caderneta da Criança.";
  else if (stage.kind === "pregnant") {
    const gain = stage.missing.length ? null : pregnancyGain(person, records);
    note = gain ? gainSentence(gain) : "Na gravidez, a conta é outra. Complete seus dados.";
    if (gain?.latest) { big = `${gainLabel(gain.latest.gain)} kg`; tag = `${gain.weeks} semanas`; }
  } else {
    const history = bmiHistory(records, person, stage), latest = history[0];
    if (latest) {
      const bands = bmiBands(person, stage, latest.time), band = bands && bandOf(bands, latest.bmi), recent = inPeriod(history, 182), old = recent.at(-1), change = recent.length > 1 ? round1(latest.bmi - old.bmi) : null;
      big = oneDecimal(latest.bmi); tag = band?.label; scale = bmiScale(person, stage, latest.time);
      note = !band ? "Informe a data de nascimento para ver a faixa certa." : change == null ? "Na faixa certa para a sua idade" : change ? `${change < 0 ? "Baixou" : "Subiu"} ${oneDecimal(change)} desde ${monthLabel(old.time)}` : `Igual a ${monthLabel(old.time)}`;
      return card(band?.ok);
    }
    if (!stage.missing.includes("height")) note = "Registre seu peso para ver o IMC.";
    else if (stage.missing.length > 1) note = "Complete seus dados para ver o IMC.";
  }
  return card(false);

  function card(ok) {
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`IMC: ${[big, tag, note].filter(Boolean).join(". ")}`} onPress={onPress} style={styles.card}>
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: `${tone.tint}22` }]}><MaterialCommunityIcons name={BMI_ICON} size={16} color={tone.tint} /></View>
        <Text style={styles.title}>IMC</Text><MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
      </View>
      {big ? <View style={styles.values}><Text style={styles.big}>{big}</Text>{tag ? <View style={[styles.tag, { backgroundColor: ok ? tone.band : colors.background }]}><Text style={[styles.tagText, { color: ok ? tone.bandInk : colors.text }]}>{tag}</Text></View> : null}</View> : null}
      {scale ? <BmiScale scale={scale} value={Number(big.replace(",", "."))} /> : null}
      <Text style={[styles.note, !big && styles.noteAlone]}>{note}</Text>
    </TouchableOpacity>;
  }
}

const createStyles = colors => StyleSheet.create({
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: 26, padding: 16, shadowColor: "#10231F", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 22, elevation: 2 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontFamily, fontSize: 14, fontWeight: "600", color: colors.text },
  values: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 8, marginBottom: 8 },
  big: { fontFamily, fontSize: 36, lineHeight: 42, fontWeight: "600", letterSpacing: -1.2, color: colors.text },
  tag: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  tagText: { fontFamily, fontSize: 13, fontWeight: "600" },
  note: { fontFamily, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 6 },
  noteAlone: { fontSize: 14.5, lineHeight: 20, color: colors.text, marginTop: 10 }
});
