import React from "react";
import { View } from "react-native";
import { useWide } from "../utils/responsive";

// Two columns on a computer; on the phone the same blocks simply follow each
// other, left first, inside the screen's own layout.
export default function Columns({ left, right, ratio = 1.5, gap = 18 }) {
  const wide = useWide();
  if (!wide || !left || !right) return <>{left}{right}</>;
  const column = flex => ({ flexGrow: flex, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 14 });
  return <View style={{ flexDirection: "row", alignItems: "flex-start", gap }}>
    <View style={column(ratio)}>{left}</View>
    <View style={column(1)}>{right}</View>
  </View>;
}
