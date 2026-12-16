import React, { useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";
import { useAppTheme } from "../context/ThemeContext";
import { fontFamily } from "../constants/theme";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = time => { const date = new Date(time); return `${date.getDate()} ${MONTHS[date.getMonth()]}${date.getFullYear() !== new Date().getFullYear() ? ` ${String(date.getFullYear()).slice(2)}` : ""}`; };
const format = value => Number.isInteger(value) ? String(value) : value.toFixed(Math.abs(value) < 10 ? 1 : 0).replace(".", ",");

// Line chart of values over time. `band` draws the reference range printed on
// the user's own report, when there is one; it is never invented here.
export default function LineChart({ points, color, band, height = 170, min: fixedMin, max: fixedMax, accessibilityLabel }) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(320);
  const left = 36, right = 14, top = 14, bottom = 28;
  const values = points.map(point => point.y).concat(band ? [band.min, band.max].filter(value => value != null) : []);
  const low = fixedMin ?? Math.min(...values), high = fixedMax ?? Math.max(...values);
  const pad = fixedMin != null ? 0 : low === high ? Math.max(1, Math.abs(low) * 0.1) : (high - low) * 0.2;
  const min = low - pad, max = high + (fixedMax != null ? 0 : pad);
  const start = points[0]?.x, end = points.at(-1)?.x;
  const x = time => end === start ? left + (width - left - right) / 2 : left + (time - start) / (end - start) * (width - left - right);
  const y = value => top + (1 - (value - min) / (max - min || 1)) * (height - top - bottom);
  const line = points.map((point, index) => `${index ? "L" : "M"}${x(point.x).toFixed(1)},${y(point.y).toFixed(1)}`).join(" ");
  const id = `fill${color.replace("#", "")}`;
  return <View onLayout={event => setWidth(Math.max(240, event.nativeEvent.layout.width))} accessible accessibilityLabel={accessibilityLabel}>
    <Svg width={width} height={height}>
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity="0.22" /><Stop offset="1" stopColor={color} stopOpacity="0" /></LinearGradient></Defs>
      {band && (band.min != null || band.max != null) ? <Rect x={left} width={width - left - right} y={y(band.max ?? max)} height={Math.max(0, y(band.min ?? min) - y(band.max ?? max))} fill={colors.success} opacity={0.1} /> : null}
      {[0, 0.5, 1].map(ratio => { const value = min + (max - min) * (1 - ratio); const yy = top + ratio * (height - top - bottom); return <React.Fragment key={ratio}><Line x1={left} x2={width - right} y1={yy} y2={yy} stroke={colors.border} strokeDasharray="4 4" /><SvgText x={0} y={yy + 4} fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{format(value)}</SvgText></React.Fragment>; })}
      {points.length > 1 ? <Path d={`${line} L${x(end)},${height - bottom} L${x(start)},${height - bottom} Z`} fill={`url(#${id})`} /> : null}
      {points.length > 1 ? <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
      {points.map((point, index) => <Circle key={index} cx={x(point.x)} cy={y(point.y)} r={index === points.length - 1 ? 5 : 3.5} fill={index === points.length - 1 ? color : colors.surface} stroke={color} strokeWidth={2} />)}
      {start != null ? <SvgText x={left} y={height - 8} fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{label(start)}</SvgText> : null}
      {end != null && end !== start ? <SvgText x={width - right} y={height - 8} textAnchor="end" fill={colors.textMuted} fontSize={10} fontFamily={fontFamily}>{label(end)}</SvgText> : null}
    </Svg>
    {band && (band.min != null || band.max != null) ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><View style={{ width: 12, height: 8, borderRadius: 2, backgroundColor: colors.success, opacity: 0.35 }} /><Text style={{ fontFamily, fontSize: 12, color: colors.textMuted }}>Faixa de referência do seu laudo</Text></View> : null}
  </View>;
}
