// A QR code drawn with plain views, one View per dark run in each row. uqr is plain JavaScript (the web uses it too),
// so this needs no native module and no rebuild.
import { useMemo } from "react";
import { View } from "react-native";
import { encode } from "uqr";
import { runs } from "./qr-runs.ts";

export function Qr({ value, size, label }: { value: string; size: number; label: string }) {
  const rows = useMemo(() => encode(value, { border: 2 }).data, [value]);
  const m = Math.floor(size / rows.length); // whole points per module, so edges stay sharp
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: m * rows.length, height: m * rows.length, backgroundColor: "#fff" }}
    >
      {rows.map((row, y) =>
        runs(row).map(([x, n]) => (
          <View key={`${y}-${x}`} style={{ position: "absolute", top: y * m, left: x * m, width: n * m, height: m, backgroundColor: "#000" }} />
        )),
      )}
    </View>
  );
}
