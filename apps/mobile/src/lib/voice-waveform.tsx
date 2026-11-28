import { Text, View } from "react-native";
import { theme } from "./ui.tsx";

// Deliberately still: these marks distinguish modes without pretending to show microphone volume.
const waves = {
  ready: [6, 14, 24, 17, 9],
  listening: [8, 20, 28, 16, 11],
  speaking: [16, 23, 10, 26, 19],
  waiting: [5, 5, 5],
  paused: [18, 18],
};

export function Waveform({ mode = "ready" }: { mode?: keyof typeof waves }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{
    flexDirection: "row", gap: 3, alignItems: "center", justifyContent: "center", height: 28,
  }}>
    {waves[mode].map((height, i) => <View key={i} style={{ width: 4, height, borderRadius: 2, backgroundColor: theme.color.text }} />)}
  </View>;
}

export function VoiceStatus({ phase }: { phase: string }) {
  const mode = phase === "Listening" ? "listening" : phase === "Speaking" ? "speaking" : phase === "Voice paused" ? "paused" : "waiting";
  return <View accessible accessibilityLabel={phase} accessibilityLiveRegion="polite"
    style={{ flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 6 }}>
    <Waveform mode={mode} />
    <Text style={{ flexShrink: 1, color: theme.color.text, fontSize: theme.font.size.small }}>{phase}</Text>
  </View>;
}
