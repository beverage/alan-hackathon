// The app's look in one place, then the building blocks every screen uses.
// Screens never write a literal colour, size of radius or shadow: they take them from `theme` or use a component
// below. Changing the look is a change to `theme` only. Current values: the original Move Together design
// (indigo on soft lilac), see ~/alan-hack/design/design-digest.md. The system font is used on purpose (no font files).
import { keyboardOverlap } from "./keyboard-overlap.ts";
import { artFor, portraitFor } from "./social-art.ts";
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardEvent,
  type PressableProps,
  type ScrollViewInstance,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";

// ── Theme ────────────────────────────────────────────────────────────────────────────────────────────────────────

const color = {
    // Colour Fields (28 Nov, chosen by Alex through impeccable's direction round; contract in
    // .impeccable/surfaces/): flat colour with no outlines, a pale lilac ground, plum ink, each friend a field of the
    // colour behind their portrait, one yellow for the action capsule. Indigo stays the companion's colour and the links'.
    // Before it: style B from design/stylegallery.html ("Alan, friendlier"), on Alan's palette (design/alan-palette.md), with
    // Kyrylo's changes of 28 Nov: no pink or red fills, teal pastel where B had pink and yellow, orange pastel for
    // the pairs, an indigo celebration with a tilted Berries sticker, Alan indigo on Check in.
    bg: "#F6F3FC", // screen background: pale lilac ground
    surface: "#FFFFFF", // cards, sheets, inputs
    surfaceAlt: "#ECE6F8", // faint panels
    primary: "#5C59F3", // Alan indigo500: main buttons, links, the celebration
    primaryPressed: "#2F33A8", // indigo700
    onPrimary: "#FFFFFF",
    onPrimarySoft: "#D6DBFF", // secondary text on primary (indigo100)
    primaryTint: "#EAE4F7", // notes, chips
    primaryTintStrong: "#D6DBFF", // indigo100
    text: "#2E2440", // plum ink
    textSecondary: "#544A6B", // grey800
    textTertiary: "#6F6689", // grey700
    chipText: "#2E2440",
    neutral: "#ECE6F8", // the paused chip, segmented tracks
    line: "#DDD4F0", // input borders, hairlines
    lineStrong: "#2E2440", // the outline of secondary buttons and switches
    good: "#D2F4F1", // teal100: "inside your plan", invitations, Berries
    goodLine: "#81DFD7", // teal300
    onGood: "#124548", // teal900
    streak: "#FFF3E5", // orange50: a pair's streak ("Going together")
    streakLine: "#FFE1C5", // orange100
    onStreak: "#282830",
    berries: "#FFFFFF", // the Berries capsule: white, so yellow stays the action's
    onBerries: "#2E2440",
    berry: "#7A4FD0", // the berry drawing
    berryLight: "#A98BEA", // teal300
    berryStem: "#2E7D5B", // teal900
    sticker: "#FFE14D", // the tilted Berries sticker on "You showed up together"
    stickerEdge: "#2E2440",
    dark: "#5C59F3", // the camera panel on Check in (indigo500, chosen over a pale variant)
    darkRaised: "#8C99FA", // indigo300
    onDark: "#FFFFFF",
    onDarkSoft: "#D6DBFF",
    dot: "#FF9D00", // "the companion has something to say" (Alan yellow700: warm, never red)
    recording: "#FF9D00", // the hold-to-talk button while it records
    shadow: "#2E2440",
    primaryShadow: "#5C59F3",
    action: "#FFE14D", // the one action capsule on a page
    actionPressed: "#F0CC1F",
    onAction: "#2E2440",
    /** A person's field: the colour behind their portrait. Sophie sage, Marc peach, Léa lilac. */
    fields: { sophie: "#BFD9C4", marc: "#F6B98A", lea: "#C9B8EE" } as Record<string, string | undefined>,
    /** Avatar discs and fields for everyone else, picked by name so a person keeps the same colour everywhere. */
    avatars: [
      { bg: "#C9B8EE", fg: "#2E2440" },
      { bg: "#BFD9C4", fg: "#2E2440" },
      { bg: "#F6B98A", fg: "#2E2440" },
    ],
} as const;

export const theme = {
  color,
  font: {
    /** undefined = the system font (San Francisco on iPhone). "ui-rounded" was tried on 28 Nov: on the phone it reached
     *  some text and not the rest (the same size and weight came out plain in one place and rounded in another), so it
     *  is off until every text can be shown to take it. */
    family: undefined as string | undefined,
    size: { display: 30, hero: 26, title: 24, lead: 17, heading: 18, body: 16, small: 14, meta: 13, tiny: 12, big: 22, number: 44 },
    weight: { regular: "400", medium: "500", semibold: "600", bold: "700", heavy: "800" } as const,
  },
  radius: { bubble: 24, bubbleTail: 8, hero: 28, card: 28, button: 999, buttonSmall: 999, tile: 28, note: 22, input: 27, pill: 999 },
  space: { screen: 20, section: 18, card: 16, gap: 10, tight: 6 },
  /** Outlines are for controls only (inputs, the quiet button); fields and cards are flat colour with none. */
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

/** `footer` stays at the foot of the screen and rides above the keyboard: the companion's message box, Home's check-in. */
export function Screen({
  children,
  tone = "plain",
  footer,
  header,
  follow = false,
}: {
  children: ReactNode;
  tone?: "plain" | "primary";
  footer?: ReactNode;
  header?: ReactNode;
  /** A chat: keep the newest line in view, and a drag puts the keyboard away. */
  follow?: boolean;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const body = (
    <ScrollView
      ref={scroll}
      style={[s.screen, tone === "primary" && { backgroundColor: c.primary }]}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={follow ? "interactive" : "none"}
      onLayout={follow ? () => scroll.current?.scrollToEnd({ animated: false }) : undefined}
      onContentSizeChange={follow ? () => scroll.current?.scrollToEnd() : undefined}
    >
      {children}
    </ScrollView>
  );
  const { bottom } = useSafeAreaInsets();
  if (!footer) return header ? <View style={s.screen}>{header}{body}</View> : body;
  if (follow) return <ChatFrame body={<>{header}{body}</>} bottom={bottom}>{footer}</ChatFrame>;
  return (
    <View style={s.screen}>
      {header}
      {body}
      <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>{footer}</View>
    </View>
  );
}

/** Clear space kept between the message box and the keyboard. */
const KEYBOARD_GAP = 16;

function ChatFrame({ body, bottom, children }: { body: ReactNode; bottom: number; children: ReactNode }) {
  const root = useRef<ComponentRef<typeof View>>(null);
  const keyboardTop = useRef<number | undefined>(undefined);
  const [inset, setInset] = useState<number | null>(null);
  const measure = useCallback(() => {
    const top = keyboardTop.current;
    if (top === undefined) { setInset(null); return; }
    root.current?.measureInWindow((_x, y, _width, height) => {
      if (keyboardTop.current === top && height > 0) setInset(keyboardOverlap(y, height, top));
    });
  }, []);
  useEffect(() => {
    const shown = (event: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(event);
      keyboardTop.current = event.endCoordinates.screenY;
      measure();
    };
    const hidden = () => { keyboardTop.current = undefined; setInset(null); };
    // An iOS sheet can still shift while the keyboard comes up: measure again once it has settled.
    const settled = (event: KeyboardEvent) => { keyboardTop.current = event.endCoordinates.screenY; measure(); };
    const subs = Platform.OS === "ios"
      ? [Keyboard.addListener("keyboardWillChangeFrame", shown), Keyboard.addListener("keyboardDidShow", settled),
        Keyboard.addListener("keyboardWillHide", hidden), Keyboard.addListener("keyboardDidHide", hidden)]
      : [Keyboard.addListener("keyboardDidShow", shown), Keyboard.addListener("keyboardDidHide", hidden)];
    keyboardTop.current = Keyboard.metrics()?.screenY;
    measure();
    return () => { keyboardTop.current = undefined; subs.forEach(sub => sub.remove()); };
  }, [measure]);
  return <View ref={root} collapsable={false} onLayout={measure} style={s.screen}>
    {body}
    <View style={[s.footer, { paddingBottom: inset === null ? Math.max(bottom, 12) : inset + KEYBOARD_GAP }]}>{children}</View>
  </View>;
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

/** A `title`, or an icon as its child (then give it an `accessibilityLabel`). */
export function Button({
  title,
  children,
  variant = "primary",
  style,
  ...rest
}: PressableProps & { title?: string; children?: ReactNode; variant?: ButtonVariant; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [
        s.button,
        buttonTone[variant],
        pressed && variant === "primary" && { backgroundColor: c.actionPressed },
        pressed && variant !== "primary" && { opacity: 0.7 },
        rest.disabled && { opacity: 0.45 },
        style,
      ]}
    >
      {children ?? <Text style={[s.buttonText, buttonTextTone[variant]]}>{title}</Text>}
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

/** "More": three discs in a row. */
export const MoreIcon = ({ color = c.text }: { color?: string }) => (
  <View style={{ flexDirection: "row", gap: 4 }}>
    {[0, 1, 2].map((i) => (
      <View key={i} style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: color }} />
    ))}
  </View>
);

/** Paused: two bars, never a broken flame. */
export const PauseIcon = ({ color = c.textSecondary, big = false }: { color?: string; big?: boolean }) => {
  const bar = { width: big ? 6 : 3, height: big ? 22 : 11, borderRadius: 3, backgroundColor: color };
  return (
    <View style={{ flexDirection: "row", gap: big ? 5 : 3 }}>
      <View style={bar} />
      <View style={bar} />
    </View>
  );
};

/** The colour of a person's field: the ground of their portrait, or one picked by name. */
export function fieldFor(name: string): string {
  const key = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return c.fields[key] ?? c.avatars[hash(name) % c.avatars.length]!.bg;
}

/** "Go on": a chevron drawn from two borders. */
export const ChevronIcon = ({ color = c.text }: { color?: string }) => (
  <View style={{ width: 11, height: 11, borderTopWidth: 3, borderRightWidth: 3, borderColor: color, borderRadius: 1, transform: [{ rotate: "45deg" }], marginRight: 4 }} />
);

/** A portrait, or a coloured disc with an initial. */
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

/** The illustration for a type of activity, marked as one. Nothing when there is none for it. */
export function ActivityArt({ activity }: { activity?: string }) {
  const art = artFor(activity);
  if (!art) return null;
  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9 }}>
      <Image source={art} resizeMode="cover" accessibilityLabel="Simulated group activity illustration"
        style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />
      <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: c.surface, borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Text style={{ fontFamily: f.family, fontSize: f.size.tiny, fontWeight: f.weight.bold, color: c.text }}>Illustration</Text>
      </View>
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
  footer: { paddingHorizontal: theme.space.screen, paddingTop: 8, backgroundColor: c.bg },
  card: {
    backgroundColor: c.surface,
    borderRadius: theme.radius.card,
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
    fontFamily: f.family,
    fontSize: f.size.body,
    color: c.text,
    // Beside a button in a Row, the input is as tall as the button.
    alignSelf: "stretch",
  },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontFamily: f.family, fontSize: f.size.meta, fontWeight: f.weight.bold, flexShrink: 1 },
  note: { backgroundColor: c.primaryTint, borderRadius: theme.radius.note, padding: 14 },
  noteText: { fontFamily: f.family, fontSize: f.size.meta, color: c.chipText, lineHeight: 19 },
});

const cardTone = StyleSheet.create({
  plain: {},
  primary: { backgroundColor: c.primary, borderColor: c.primary, borderRadius: theme.radius.hero, ...theme.shadow.button },
  tint: { backgroundColor: c.primaryTint, borderColor: c.primaryTintStrong, ...theme.shadow.none },
  good: { backgroundColor: c.good, borderColor: c.goodLine, ...theme.shadow.none },
  streak: { backgroundColor: c.streak, borderColor: c.streakLine, ...theme.shadow.none },
  berries: { backgroundColor: c.berries, borderColor: c.goodLine, ...theme.shadow.none },
  neutral: { backgroundColor: c.neutral, borderColor: c.line, ...theme.shadow.none },
  dark: { backgroundColor: c.dark, borderColor: c.dark, borderRadius: theme.radius.hero },
});

const buttonTone = StyleSheet.create({
  primary: { backgroundColor: c.action, ...theme.shadow.button },
  secondary: { backgroundColor: c.surface, borderRadius: theme.radius.buttonSmall, borderWidth: theme.border.width, borderColor: c.lineStrong },
  text: { backgroundColor: "transparent", paddingVertical: 10 },
  onPrimary: { backgroundColor: c.onPrimary },
});

const buttonTextTone = StyleSheet.create({
  primary: { color: c.onAction },
  secondary: { color: c.text, fontWeight: f.weight.bold },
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
