// Home's weekly plan. The art uses a 192 × 96 coordinate system so the path,
// its fill and the check-in markers scale together on every screen.
import { useState } from "react";
import type { MemberHome } from "@base/shared";
import { longDate } from "./move-together.ts";
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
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

export function WeeklyGoalTrail({ plan, choose }: { plan: NonNullable<MemberHome["plan"]>; choose: () => void }) {
  const { weeklyDose: dose, doneThisWeek: done, completedSessions, nextBooking } = plan;
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  // Long activity names or enlarged text get full-width wrapping captions beneath the map.
  const inline = completedSessions && completedSessions.length > 0 && dose <= 3 && fontScale <= 1.1 && width >= 280
    && completedSessions.every(s => s.activity.length <= 10);
  const current = point(Math.min(done, dose) / dose, width);
  const flag = point(nextBooking ? Math.min(done + 1, dose) / dose : 1, width);
  const complete = done >= dose;
  const art = { width, height: width / 2 };
  const moSize = Math.min(42, width / 7);
  const marker = Math.min(22, width / 12);
  return (
    <Card style={{ gap: 4 }}>
      <Heading>Move {dose === 1 ? "once" : dose + " times"} this week</Heading>
      <Body>{done} {done === 1 ? "session" : "sessions"} completed{complete ? " · Goal reached" : ""}</Body>
      <View
        accessible={Boolean(inline)}
        accessibilityRole="image"
        accessibilityLabel={inline ? completedSessions.map((s, i) => `Session ${i + 1}, ${longDate(s.date)}, ${s.activity}`).join(". ") : undefined}
        accessibilityElementsHidden={!inline}
        importantForAccessibility={inline ? "yes" : "no-hide-descendants"}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{ width: "100%", aspectRatio: 2 }}
      >
        {width > 0 && <>
          <Image source={PARK} resizeMode="stretch" style={art} />
          {done > 0 && <View style={[styles.fill, { width: current.left }]}>
            <Image source={PROGRESS} resizeMode="stretch" style={art} />
          </View>}
          <View style={[styles.flagpole, { left: flag.left, top: flag.top - 24 }]}>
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
          {inline && completedSessions.map((session, index) => {
            const p = point((index + 1) / dose, width);
            const labelWidth = Math.min(104, width * 0.8 / dose);
            return <Text key={index} style={[styles.mapLabel, { width: labelWidth,
              left: Math.min(width - labelWidth, Math.max(0, p.left - labelWidth / 2)), top: p.top + marker / 2 + 2 }]}>
              {longDate(session.date).slice(0, 3)} · {session.activity}
            </Text>;
          })}
          <Image source={MASCOT_PICTURES[complete ? "happy" : "idle"].corner} resizeMode="contain"
            style={{ position: "absolute", left: Math.max(0, current.left - moSize * (complete ? 1 : 0.5)), top: current.top - marker / 2 - moSize, width: moSize, height: moSize }} />
        </>}
      </View>
      {!inline && completedSessions && completedSessions.length > 0 && (
        <View style={styles.labels}>
          {completedSessions.map((session, index) => (
            <Text key={index} accessibilityLabel={`Session ${index + 1}, ${longDate(session.date)}, ${session.activity}`} style={styles.label}>
              {longDate(session.date).slice(0, 3)} · {session.activity}
            </Text>
          ))}
        </View>
      )}
      {nextBooking && <Body>Booked · {longDate(nextBooking.date)}, {nextBooking.start} · {nextBooking.activity}</Body>}
      {!complete && !nextBooking && <Button title="Choose a session" variant="text" onPress={choose} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  mapLabel: { position: "absolute", textAlign: "center", color: theme.color.text, fontSize: theme.font.size.tiny, fontWeight: theme.font.weight.bold },
  labels: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.space.card, rowGap: theme.space.tight },
  label: { fontWeight: theme.font.weight.semibold, fontSize: theme.font.size.small, color: theme.color.textSecondary, flexShrink: 1 },
  fill: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
  flagpole: { position: "absolute", height: 24, borderLeftWidth: 2, borderColor: theme.color.primaryPressed },
  flag: { borderTopWidth: 4, borderBottomWidth: 4, borderLeftWidth: 9,
    borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: theme.color.primaryPressed },
  marker: { position: "absolute", borderRadius: theme.radius.pill, borderWidth: 2, borderColor: theme.color.primaryPressed,
    justifyContent: "center", alignItems: "center" },
  digit: { fontWeight: theme.font.weight.bold, fontSize: theme.font.size.tiny, includeFontPadding: false },
});
