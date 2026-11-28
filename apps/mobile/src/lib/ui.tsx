// The app's look in one place, then the building blocks every screen uses.
// Screens never write a literal colour, size of radius or shadow: they take them from `theme` or use a component
// below. Changing the look is a change to `theme` only. Current values: the original Move Together design
// (indigo on soft lilac), see ~/alan-hack/design/design-digest.md. The system font is used on purpose (no font files).
import { portraitFor } from "./social-art.ts";
import type { ReactNode } from "react";
import {
  Image,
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
    // Style B from design/stylegallery.html ("Alan, friendlier"), on Alan's palette (design/alan-palette.md), with
    // Kyrylo's changes of 28 Nov: no pink or red fills, teal pastel where B had pink and yellow, orange pastel for
    // the pairs, an indigo celebration with a tilted Berries sticker, Alan indigo on Check in.
    bg: "#FFFFFF", // screen background (Alan grey0)
    surface: "#FFFFFF", // cards, sheets, inputs
    surfaceAlt: "#F5F8FE", // faint panels (grey50)
    primary: "#5C59F3", // Alan indigo500: main buttons, links, the celebration
    primaryPressed: "#2F33A8", // indigo700
    onPrimary: "#FFFFFF",
    onPrimarySoft: "#D6DBFF", // secondary text on primary (indigo100)
    primaryTint: "#F0F3FF", // notes, chips (indigo50)
    primaryTintStrong: "#D6DBFF", // indigo100
    text: "#282830", // grey900
    textSecondary: "#464754", // grey800
    textTertiary: "#656779", // grey700
    chipText: "#282830",
    neutral: "#F5F8FE", // the paused chip, segmented tracks
    line: "#D6DBFF", // card and input borders (B: 1.5px indigo100)
    lineStrong: "#282830", // the outline of secondary buttons and switches
    good: "#D2F4F1", // teal100: "inside your plan", invitations, Berries
    goodLine: "#81DFD7", // teal300
    onGood: "#124548", // teal900
    streak: "#FFF3E5", // orange50: a pair's streak ("Going together")
    streakLine: "#FFE1C5", // orange100
    onStreak: "#282830",
    berries: "#D2F4F1", // teal100 (B's yellow, swapped for teal)
    onBerries: "#124548",
    berry: "#2AA79C", // teal500: the berry drawing
    berryLight: "#81DFD7", // teal300
    berryStem: "#124548", // teal900
    sticker: "#D2F4F1", // the tilted Berries sticker on "You showed up together"
    stickerEdge: "#2AA79C",
    dark: "#5C59F3", // the camera panel on Check in (indigo500, chosen over a pale variant)
    darkRaised: "#8C99FA", // indigo300
    onDark: "#FFFFFF",
    onDarkSoft: "#D6DBFF",
    dot: "#FF9D00", // "the companion has something to say" (Alan yellow700: warm, never red)
    recording: "#FF9D00", // the hold-to-talk button while it records
    shadow: "#282830",
    primaryShadow: "#5C59F3",
    /** Avatar discs, picked by name so a person keeps the same colour everywhere. No pink. */
    avatars: [
      { bg: "#8C99FA", fg: "#0C0A66" },
      { bg: "#81DFD7", fg: "#124548" },
      { bg: "#FFBD7A", fg: "#282830" },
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
  radius: { bubble: 22, bubbleTail: 6, hero: 24, card: 24, button: 20, buttonSmall: 20, tile: 24, note: 18, input: 16, pill: 999 },
  space: { screen: 20, section: 18, card: 16, gap: 10, tight: 6 },
  /** B draws with borders, not shadows. */
  border: { width: 1.5 },
  shadow: {
    card: {},
    button: {},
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
  const portrait = portraitFor(name);
  if (portrait) return (
    <Image source={portrait} accessible={false} style={{ width: size, height: size, borderRadius: size / 2,
      borderWidth: ring ? 2 : 0, borderColor: c.surface }} />
  );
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

/** The week's plan as ticket stubs: a filled circle with a tick per session done, a dashed one per session to go. */
export function PlanDots({ done, total }: { done: number; total: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {Array.from({ length: Math.max(total, 0) }, (_, i) => {
        const on = i < done;
        return (
          <View
            key={i}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              borderWidth: 2,
              borderStyle: on ? "solid" : "dashed",
              borderColor: on ? c.primary : c.primaryTintStrong,
              backgroundColor: on ? c.primary : c.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {on && <Text style={{ color: c.onPrimary, fontSize: f.size.heading, fontWeight: f.weight.heavy }}>✓</Text>}
          </View>
        );
      })}
    </View>
  );
}

/** A switch drawn as in style B: indigo when on, an outlined track with a dark knob when off. Plain views. */
export function Toggle({ value, onValueChange, accessibilityLabel }: { value: boolean; onValueChange: (v: boolean) => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={{
        width: 50,
        height: 30,
        borderRadius: 15,
        borderWidth: theme.border.width,
        borderColor: value ? c.primary : c.lineStrong,
        backgroundColor: value ? c.primary : c.surface,
        padding: 3,
        alignItems: value ? "flex-end" : "flex-start",
        justifyContent: "center",
      }}
    >
      <View style={{ width: 21, height: 21, borderRadius: 11, backgroundColor: value ? c.onPrimary : c.lineStrong }} />
    </Pressable>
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
  card: {
    backgroundColor: c.surface,
    borderRadius: theme.radius.card,
    borderWidth: theme.border.width,
    borderColor: c.line,
    padding: theme.space.card,
    gap: theme.space.gap,
    ...theme.shadow.card,
  },
  row: { flexDirection: "row", alignItems: "center" },
  divider: { height: 0, borderTopWidth: theme.border.width, borderColor: c.line },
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
    borderWidth: theme.border.width,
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
  primary: { backgroundColor: c.primary, borderColor: c.primary, borderRadius: theme.radius.hero, ...theme.shadow.button },
  // Soft fills carry no outline (Kyrylo, 28 Nov: fewer outlines, more soft fills from Alan's palette).
  tint: { backgroundColor: c.primaryTint, borderColor: c.primaryTint, ...theme.shadow.none },
  good: { backgroundColor: c.good, borderColor: c.good, ...theme.shadow.none },
  streak: { backgroundColor: c.streak, borderColor: c.streak, ...theme.shadow.none },
  berries: { backgroundColor: c.berries, borderColor: c.berries, ...theme.shadow.none },
  neutral: { backgroundColor: c.neutral, borderColor: c.neutral, ...theme.shadow.none },
  dark: { backgroundColor: c.dark, borderColor: c.dark, borderRadius: theme.radius.hero },
});

const buttonTone = StyleSheet.create({
  primary: { backgroundColor: c.primary, ...theme.shadow.button },
  secondary: { backgroundColor: c.primaryTint, borderRadius: theme.radius.buttonSmall },
  text: { backgroundColor: "transparent", paddingVertical: 10 },
  onPrimary: { backgroundColor: c.onPrimary },
});

const buttonTextTone = StyleSheet.create({
  primary: { color: c.onPrimary },
  secondary: { color: c.primary, fontWeight: f.weight.heavy },
  text: { color: c.primary, fontWeight: f.weight.bold },
  onPrimary: { color: c.primary },
});

const pillTone = StyleSheet.create({
  good: { backgroundColor: c.good },
  streak: { backgroundColor: c.surface, borderWidth: theme.border.width, borderColor: c.streakLine },
  berries: { backgroundColor: c.berries },
  neutral: { backgroundColor: c.neutral, borderWidth: theme.border.width, borderColor: c.line },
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
