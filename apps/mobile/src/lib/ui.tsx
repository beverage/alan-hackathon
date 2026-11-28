// The app's look in one place, then the building blocks every screen uses.
// Screens never write a literal colour, size of radius or shadow: they take them from `theme` or use a component
// below. Changing the look is a change to `theme` only. Current values: the original Move Together design
// (indigo on soft lilac), see ~/alan-hack/design/design-digest.md. The system font is used on purpose (no font files).
import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";

// ── Theme ────────────────────────────────────────────────────────────────────────────────────────────────────────

const color = {
    bg: "#F6F5FB", // screen background
    surface: "#FFFFFF", // cards, sheets, inputs
    primary: "#4B4DED", // main buttons, plan card, the success screen
    primaryPressed: "#3436C9",
    onPrimary: "#FFFFFF", // text and icons on primary
    onPrimarySoft: "#DCD9FF", // secondary text on primary
    primaryTint: "#ECEBFF", // notes, chips, soft tiles
    primaryTintStrong: "#DCD9FF",
    text: "#1B1A3A",
    textSecondary: "#5D5B78",
    textTertiary: "#8A88A3",
    chipText: "#3D3B58",
    neutral: "#F1F0F8", // secondary buttons, the paused chip
    line: "#E4E2F0", // hairlines, input borders, empty progress
    good: "#DDF5EC", // "inside your plan", friends going
    onGood: "#1F6E52",
    streak: "#FFE9DC", // a pair's streak and multiplier
    onStreak: "#B4441C",
    berries: "#FFF3C9",
    onBerries: "#4A3600",
    berry: "#6246EA", // the berry drawing
    berryLight: "#8B70FF",
    berryStem: "#2F8F5B",
    dark: "#15143A", // the camera panel on Check in
    darkRaised: "#24235A",
    onDark: "#FFFFFF",
    onDarkSoft: "#A8A9FF",
    dot: "#F26B3A", // "the companion has something to say" (warm orange, never red)
    recording: "#F26B3A", // the hold-to-talk button while it records (warm orange, never red)
    shadow: "#1B1A3A",
    primaryShadow: "#4B4DED",
    /** Avatar discs, picked by name so a person keeps the same colour everywhere. */
    avatars: [
      { bg: "#DDF5EC", fg: "#1F6E52" },
      { bg: "#FFE9DC", fg: "#B4441C" },
      { bg: "#ECEBFF", fg: "#3436C9" },
      { bg: "#FFF3C9", fg: "#6B4E00" },
    ],
} as const;

export const theme = {
  color,
  font: {
    /** undefined = the system font (San Francisco on iPhone). */
    family: undefined as string | undefined,
    size: { display: 30, hero: 26, title: 24, lead: 17, heading: 18, body: 16, small: 14, meta: 13, tiny: 12, big: 22, number: 44 },
    weight: { regular: "400", medium: "500", semibold: "600", bold: "700", heavy: "800" } as const,
  },
  radius: { bubble: 22, bubbleTail: 6, hero: 28, card: 24, button: 18, buttonSmall: 16, tile: 18, note: 18, input: 16, pill: 999 },
  space: { screen: 20, section: 18, card: 16, gap: 10, tight: 6 },
  shadow: {
    card: { shadowColor: color.shadow, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 24, elevation: 2 },
    button: { shadowColor: color.primaryShadow, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 24, elevation: 4 },
    none: {},
  },
} as const;

const c = theme.color;
const f = theme.font;

/** The older names, still used by the base slice's screens (notes, settings, scan). Kept in step with the theme. */
export const colors = { bg: c.bg, fg: c.text, muted: c.textSecondary, accent: c.primary, card: c.surface, line: c.line };

// ── Layout ───────────────────────────────────────────────────────────────────────────────────────────────────────

export function Screen({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "primary" }) {
  return (
    <ScrollView
      style={[s.screen, tone === "primary" && { backgroundColor: c.primary }]}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  tone = "plain",
  style,
}: {
  children: ReactNode;
  tone?: "plain" | "primary" | "tint" | "good" | "streak" | "berries" | "neutral" | "dark";
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[s.card, cardTone[tone], style]}>{children}</View>;
}

/** A card the whole of which can be tapped. */
export function PressableCard({ children, style, ...rest }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable {...rest} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, style]}>{children}</View>
);

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ gap: theme.space.gap }}>
    <Heading>{title}</Heading>
    {children}
  </View>
);

/** A thin rule, dashed for the ticket's tear line. */
export const Divider = ({ dashed = false }: { dashed?: boolean }) => (
  <View style={[s.divider, dashed && { borderStyle: "dashed" }]} />
);

// ── Text ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; onPrimary?: boolean };

export const Title = ({ children, style, onPrimary }: TextProps) => (
  <Text style={[s.title, onPrimary && { color: c.onPrimary }, style]}>{children}</Text>
);
export const Heading = ({ children, style, onPrimary }: TextProps) => (
  <Text style={[s.heading, onPrimary && { color: c.onPrimary }, style]}>{children}</Text>
);
export const Body = ({ children, style, onPrimary }: TextProps) => (
  <Text style={[s.body, onPrimary && { color: c.onPrimary }, style]}>{children}</Text>
);
export const Muted = ({ children, style, onPrimary }: TextProps) => (
  <Text style={[s.muted, onPrimary && { color: c.onPrimarySoft }, style]}>{children}</Text>
);
export const Label = ({ children, style, onPrimary }: TextProps) => (
  <Text style={[s.label, onPrimary && { color: c.onPrimarySoft }, style]}>{children}</Text>
);

/** The line every surface carries, small, at the foot of the screen. */
export const Notice = ({ children, onPrimary }: { children: ReactNode; onPrimary?: boolean }) => (
  <Text style={[s.notice, onPrimary && { color: c.onPrimarySoft }]}>{children}</Text>
);

/** An error from the API, said plainly and in a neutral colour (never red). */
export const Problem = ({ children }: { children: ReactNode }) => (
  <Note>
    <Text style={s.noteText}>{children}</Text>
  </Note>
);

// ── Controls ─────────────────────────────────────────────────────────────────────────────────────────────────────

type ButtonVariant = "primary" | "secondary" | "text" | "onPrimary";

export function Button({ title, variant = "primary", style, ...rest }: PressableProps & { title: string; variant?: ButtonVariant; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [
        s.button,
        buttonTone[variant],
        pressed && variant === "primary" && { backgroundColor: c.primaryPressed },
        pressed && variant !== "primary" && { opacity: 0.7 },
        rest.disabled && { opacity: 0.45 },
        style,
      ]}
    >
      <Text style={[s.buttonText, buttonTextTone[variant]]}>{title}</Text>
    </Pressable>
  );
}

/** The join button and "Not this week" side by side, with the same weight: saying no is as easy as saying yes. */
export function ChoiceRow({ yes, onYes, no = "Not this week", onNo }: { yes: string; onYes: () => void; no?: string; onNo: () => void }) {
  return (
    <Row style={{ gap: theme.space.gap }}>
      <Button title={yes} onPress={onYes} style={{ flex: 1, paddingVertical: 14 }} />
      <Button title={no} variant="secondary" onPress={onNo} style={{ flex: 1, paddingVertical: 14 }} />
    </Row>
  );
}

export function Input({ style, ...rest }: TextInputProps) {
  return <TextInput placeholderTextColor={c.textTertiary} {...rest} style={[s.input, style]} />;
}

// ── Small pieces ─────────────────────────────────────────────────────────────────────────────────────────────────

type PillTone = "good" | "streak" | "berries" | "neutral" | "primary" | "surface" | "onPrimary";

export function Pill({ children, tone = "neutral", big = false, style }: { children: ReactNode; tone?: PillTone; big?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.pill, pillTone[tone], big && { paddingHorizontal: 14, paddingVertical: 8 }, style]}>
      {typeof children === "string" || typeof children === "number" ? (
        <Text style={[s.pillText, pillTextTone[tone], big && { fontSize: f.size.small }]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

/** A pair's multiplier, "×1.2". Paused pairs keep their number, in a neutral pill. */
export const Multiplier = ({ value, paused = false, prefix = "" }: { value: number; paused?: boolean; prefix?: string }) => (
  <Pill tone={paused ? "neutral" : "streak"} style={{ alignSelf: "auto" }}>{`${prefix}×${formatMultiplier(value)}`}</Pill>
);

export const formatMultiplier = (m: number) => (Number.isInteger(m) ? m.toFixed(0) : String(Math.round(m * 10) / 10));

/** Three berries and a stem, drawn from discs. */
export function BerryIcon({ size = 22 }: { size?: number }) {
  const d = size * 0.46;
  const disc = (left: number, top: number, color: string) => (
    <View style={{ position: "absolute", left, top, width: d, height: d, borderRadius: d / 2, backgroundColor: color }} />
  );
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: "absolute", left: size * 0.47, top: 0, width: 2, height: size * 0.3, backgroundColor: c.berryStem, borderRadius: 1 }} />
      {disc(size * 0.27, size * 0.22, c.berryLight)}
      {disc(size * 0.04, size * 0.5, c.berry)}
      {disc(size * 0.5, size * 0.5, c.berry)}
    </View>
  );
}

/** The Berries total or a gain: "+12" with the drawing. */
export function Berries({ amount, plus = false, big = false, caption }: { amount: number; plus?: boolean; big?: boolean; caption?: string }) {
  return (
    <View style={[s.pill, pillTone.berries, { gap: 6, alignSelf: "auto" }, big && { paddingHorizontal: 18, paddingVertical: 10, gap: 10 }]}>
      <BerryIcon size={big ? 30 : 18} />
      <Text style={[s.pillText, { color: c.onBerries, fontSize: big ? 26 : f.size.small, fontWeight: f.weight.heavy }]}>
        {plus ? `+${amount}` : amount}
      </Text>
      {caption && <Text style={[s.pillText, { color: c.onBerries, fontWeight: f.weight.semibold }]}>{caption}</Text>}
    </View>
  );
}

/** Paused: two bars, never a broken flame. */
export const PauseIcon = ({ color = c.textSecondary }: { color?: string }) => (
  <View style={{ flexDirection: "row", gap: 3 }}>
    <View style={{ width: 3, height: 11, borderRadius: 1.5, backgroundColor: color }} />
    <View style={{ width: 3, height: 11, borderRadius: 1.5, backgroundColor: color }} />
  </View>
);

/** A coloured disc with an initial. */
export function Avatar({ name, size = 40, ring = false }: { name: string; size?: number; ring?: boolean }) {
  const tone = c.avatars[hash(name) % c.avatars.length]!;
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: tone.bg, alignItems: "center", justifyContent: "center" },
        ring && { borderWidth: 2, borderColor: c.surface },
      ]}
    >
      <Text style={{ color: tone.fg, fontWeight: f.weight.heavy, fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

/** Overlapping avatars, as on the session rows. */
export function AvatarStack({ names, size = 32 }: { names: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: "row" }}>
      {names.map((n, i) => (
        <View key={n + i} style={{ marginLeft: i === 0 ? 0 : -size * 0.3 }}>
          <Avatar name={n} size={size} ring />
        </View>
      ))}
    </View>
  );
}

/** "1 of 3": one short bar per session in the week's plan. */
export function PlanBars({ done, total, onPrimary = false }: { done: number; total: number; onPrimary?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 5 }}>
      {Array.from({ length: Math.max(total, 0) }, (_, i) => (
        <View
          key={i}
          style={{
            width: 26,
            height: 8,
            borderRadius: 4,
            backgroundColor: i < done ? (onPrimary ? c.onPrimary : c.primary) : onPrimary ? c.primaryPressed : c.line,
          }}
        />
      ))}
    </View>
  );
}

/** A soft tinted box for the privacy sentences ("Friends see…"). */
export const Note = ({ children }: { children: ReactNode }) => <View style={s.note}>{children}</View>;
export const NoteText = ({ children }: { children: ReactNode }) => <Text style={s.noteText}>{children}</Text>;

/** One label and its value on a line, as in the booking's price and "Friends see". */
export const KeyValue = ({ label, value }: { label: string; value: string }) => (
  <Row style={{ justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
    <Muted>{label}</Muted>
    <Text style={[s.body, { fontWeight: f.weight.bold, flexShrink: 1, textAlign: "right" }]}>{value}</Text>
  </Row>
);

function hash(t: string) {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// ── Styles ───────────────────────────────────────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { padding: theme.space.screen, paddingBottom: 40, gap: theme.space.section },
  card: { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: theme.space.card, gap: theme.space.gap, ...theme.shadow.card },
  row: { flexDirection: "row", alignItems: "center" },
  divider: { height: 0, borderTopWidth: 1.5, borderColor: c.line },
  title: { fontFamily: f.family, fontSize: f.size.title, fontWeight: f.weight.heavy, color: c.text, letterSpacing: -0.4 },
  heading: { fontFamily: f.family, fontSize: f.size.heading, fontWeight: f.weight.heavy, color: c.text, letterSpacing: -0.2 },
  body: { fontFamily: f.family, fontSize: f.size.body, color: c.text, lineHeight: 22 },
  muted: { fontFamily: f.family, fontSize: f.size.meta, color: c.textSecondary, lineHeight: 18 },
  label: { fontFamily: f.family, fontSize: f.size.meta, fontWeight: f.weight.semibold, color: c.textSecondary },
  notice: { fontFamily: f.family, fontSize: f.size.tiny, color: c.textTertiary, textAlign: "center", lineHeight: 16, marginTop: 8 },
  button: { borderRadius: theme.radius.button, paddingVertical: 17, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  buttonText: { fontFamily: f.family, fontSize: f.size.body, fontWeight: f.weight.heavy },
  input: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1.5,
    borderRadius: theme.radius.input,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: f.size.body,
    color: c.text,
  },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontFamily: f.family, fontSize: f.size.meta, fontWeight: f.weight.bold, flexShrink: 1 },
  note: { backgroundColor: c.primaryTint, borderRadius: theme.radius.note, padding: 14 },
  noteText: { fontFamily: f.family, fontSize: f.size.meta, color: c.chipText, lineHeight: 19 },
});

const cardTone = StyleSheet.create({
  plain: {},
  primary: { backgroundColor: c.primary, borderRadius: theme.radius.hero, ...theme.shadow.button },
  tint: { backgroundColor: c.primaryTint, ...theme.shadow.none },
  good: { backgroundColor: c.good, ...theme.shadow.none },
  streak: { backgroundColor: c.streak, ...theme.shadow.none },
  berries: { backgroundColor: c.berries, ...theme.shadow.none },
  neutral: { backgroundColor: c.neutral, ...theme.shadow.none },
  dark: { backgroundColor: c.dark, borderRadius: theme.radius.hero },
});

const buttonTone = StyleSheet.create({
  primary: { backgroundColor: c.primary, ...theme.shadow.button },
  secondary: { backgroundColor: c.neutral, borderRadius: theme.radius.buttonSmall },
  text: { backgroundColor: "transparent", paddingVertical: 10 },
  onPrimary: { backgroundColor: c.onPrimary },
});

const buttonTextTone = StyleSheet.create({
  primary: { color: c.onPrimary },
  secondary: { color: c.text, fontWeight: f.weight.bold },
  text: { color: c.primary, fontWeight: f.weight.bold },
  onPrimary: { color: c.primary },
});

const pillTone = StyleSheet.create({
  good: { backgroundColor: c.good },
  streak: { backgroundColor: c.streak },
  berries: { backgroundColor: c.berries },
  neutral: { backgroundColor: c.neutral },
  primary: { backgroundColor: c.primaryTint },
  surface: { backgroundColor: c.surface },
  onPrimary: { backgroundColor: c.primaryPressed },
});

const pillTextTone = StyleSheet.create({
  good: { color: c.onGood },
  streak: { color: c.onStreak },
  berries: { color: c.onBerries },
  neutral: { color: c.textSecondary },
  primary: { color: c.primaryPressed },
  surface: { color: c.chipText },
  onPrimary: { color: c.onPrimary },
});
