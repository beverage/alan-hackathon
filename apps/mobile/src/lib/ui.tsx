// A few neutral building blocks. A pack's design replaces the values in `colors`; keep screens using these.
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type PressableProps } from "react-native";

export const colors = { bg: "#fafaf7", fg: "#1d1d1b", muted: "#6b6b66", accent: "#2f5bea", card: "#ffffff", line: "#e4e4de" };

export function Screen({ children }: { children: ReactNode }) {
  return <ScrollView style={s.screen} contentContainerStyle={s.content}>{children}</ScrollView>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

export function Button({ title, ...rest }: PressableProps & { title: string }) {
  return (
    <Pressable {...rest} style={({ pressed }) => [s.button, (pressed || rest.disabled) && { opacity: 0.6 }]}>
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}

export const Muted = ({ children }: { children: ReactNode }) => <Text style={s.muted}>{children}</Text>;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  card: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 12, padding: 16, gap: 6 },
  button: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 14, alignItems: "center" },
  buttonText: { color: "white", fontWeight: "600", fontSize: 16 },
  muted: { color: colors.muted },
});
