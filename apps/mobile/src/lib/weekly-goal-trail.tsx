// Home's weekly plan. The art uses a 192 × 96 coordinate system so the path,
// its fill and the check-in markers scale together on every screen.
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { MASCOT_PICTURES } from "./mascot.tsx";
import { Body, Button, Card, Heading, theme } from "./ui.tsx";

const PARK = require("../../assets/images/goal/park.png");
const PROGRESS = require("../../assets/images/goal/progress.png");

function point(fraction: number, width: number) {
  // The two Bézier segments in the artwork have evenly spaced horizontal controls.
  const first = fraction <= 0.5;
  const t = first ? fraction * 2 : (fraction - 0.5) * 2;
  const u = 1 - t;
  const y = first
    ? 75 * u ** 3 + 3 * 75 * u ** 2 * t + 3 * 66 * u * t ** 2 + 57 * t ** 3
    : 57 * u ** 3 + 3 * 48 * u ** 2 * t + 3 * 37 * u * t ** 2 + 37 * t ** 3;
  return { left: ((8 + 168 * fraction) / 192) * width, top: (y / 192) * width };
}

export function WeeklyGoalTrail({ dose, done, choose }: { dose: number; done: number; choose: () => void }) {
  const [width, setWidth] = useState(0);
  const current = point(Math.min(done, dose) / dose, width);
  const finish = point(1, width);
  const complete = done >= dose;
  const art = { width, height: width / 2 };
  const moSize = Math.min(42, width / 7);
  const marker = Math.min(22, width / 12);
  return (
    <Card style={{ gap: 4 }}>
      <Heading>Move {dose === 1 ? "once" : dose + " times"} this week</Heading>
      <Body>{done} {done === 1 ? "session" : "sessions"} completed{complete ? " · Goal reached" : ""}</Body>
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{ width: "100%", aspectRatio: 2 }}
      >
        {width > 0 && <>
          <Image source={PARK} resizeMode="stretch" style={art} />
          {done > 0 && <View style={[styles.fill, { width: current.left }]}>
            <Image source={PROGRESS} resizeMode="stretch" style={art} />
          </View>}
          <View style={[styles.flagpole, { left: finish.left, top: finish.top - 24 }]}>
            <View style={styles.flag} />
          </View>
          {Array.from({ length: dose }, (_, index) => {
            const n = index + 1;
            const p = point(n / dose, width);
            const checked = n <= done;
            return (
              <View key={n} style={[styles.marker, {
                left: p.left - marker / 2, top: p.top - marker / 2, width: marker, height: marker,
                backgroundColor: checked ? theme.color.primaryPressed : theme.color.surface,
              }]}>
                <Text allowFontScaling={false} style={[styles.digit, { color: checked ? theme.color.onPrimary : theme.color.text }]}>{checked ? "✓" : n}</Text>
              </View>
            );
          })}
          <Image source={MASCOT_PICTURES[complete ? "happy" : "idle"].corner} resizeMode="contain"
            style={{ position: "absolute", left: Math.max(0, current.left - moSize * (complete ? 1 : 0.5)), top: current.top - marker / 2 - moSize, width: moSize, height: moSize }} />
        </>}
      </View>
      {!complete && <Button title="Choose a session" variant="text" onPress={choose} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  flagpole: { position: "absolute", height: 24, borderLeftWidth: 2, borderColor: theme.color.primaryPressed },
  flag: { borderTopWidth: 4, borderBottomWidth: 4, borderLeftWidth: 9,
    borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: theme.color.primaryPressed },
  marker: { position: "absolute", borderRadius: theme.radius.pill, borderWidth: 2, borderColor: theme.color.primaryPressed,
    justifyContent: "center", alignItems: "center" },
  digit: { fontWeight: theme.font.weight.bold, fontSize: theme.font.size.tiny, includeFontPadding: false },
});
