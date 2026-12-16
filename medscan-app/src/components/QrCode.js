import React from "react";
import Svg, { Path, Rect } from "react-native-svg";
import QRCode from "qrcode";

// QR code drawn with react-native-svg so it works on web and on the phone
// without a native module.
export default function QrCode({ value, size = 200, color = "#0B2A25", background = "#FFFFFF" }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const count = qr.modules.size, margin = 2, cell = size / (count + margin * 2);
  let path = "";
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (qr.modules.get(row, col)) path += `M${((col + margin) * cell).toFixed(2)},${((row + margin) * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
  return <Svg width={size} height={size} accessibilityLabel="Código QR"><Rect width={size} height={size} fill={background} rx={12} /><Path d={path} fill={color} /></Svg>;
}
