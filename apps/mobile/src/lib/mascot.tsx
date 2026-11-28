// The mascot (companion.md, section 9): a round, fluffy creature in a corner of the app. It looks the way the member
// probably feels (toy brief, "The looks"), has a dot when it has something to say, and opens the card on a tap. It never
// pops up or changes on its own. Each look moves as a whole (mascot-motion.ts): a hop, a tilt, a squash and a stretch
// from its feet; `resting` also lets a few "z"s float up; a perky hop while it has something to say. With Reduce Motion
// on, nothing moves. Same props as <Toy> plus `mood`, so swapping one for the other is one line.
// Pictures are PNGs (no react-native-svg): `-small` is a simpler drawing for the corner, the other one for the card.
// Owner: screens.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Pressable, View } from "react-native";
import { MOOD_MOTION, SAY_HOP, ZZZ, type MascotMood, type MotionStep, type Pose } from "./mascot-motion.ts";
import { theme } from "./ui.tsx";

export type { MascotMood };

type Pictures = { card: number; corner: number };

const IDLE: Pictures = {
  card: require("../../assets/images/mascot/mascot-idle.png"),
  corner: require("../../assets/images/mascot/mascot-idle-small.png"),
};
const HAPPY: Pictures = {
  card: require("../../assets/images/mascot/mascot-happy.png"),
  corner: require("../../assets/images/mascot/mascot-happy-small.png"),
};
const SPORTY: Pictures = {
  card: require("../../assets/images/mascot/mascot-sporty.png"),
  corner: require("../../assets/images/mascot/mascot-sporty-small.png"),
};
const TIRED: Pictures = {
  card: require("../../assets/images/mascot/mascot-tired.png"),
  corner: require("../../assets/images/mascot/mascot-tired-small.png"),
};
const RESTING: Pictures = {
  card: require("../../assets/images/mascot/mascot-resting.png"),
  corner: require("../../assets/images/mascot/mascot-resting-small.png"),
};
const CALM: Pictures = {
  card: require("../../assets/images/mascot/mascot-calm.png"),
  corner: require("../../assets/images/mascot/mascot-calm-small.png"),
};
export const MASCOT_PICTURES: Record<MascotMood, Pictures> = {
  idle: IDLE,
  sporty: SPORTY,
  tired: TIRED,
  resting: RESTING,
  happy: HAPPY,
  calm: CALM,
};

/** The simpler corner drawing is 56 points wide (its @3x file 168 px), so it stays sharp only up to 56. Anything larger
 *  takes the detailed drawing, which is 160 points (480 px at @3x) and so sharp up to 160 on an iPhone. */
const CORNER_MAX = 56;

/** Without `onPress` it is only a picture (the companion card's face): no button, nothing for a screen reader. */
export function Mascot({
  mood = "idle",
  hasSomething,
  onPress,
  size = 44,
}: {
  mood?: MascotMood;
  hasSomething: boolean;
  onPress?: () => void;
  size?: number;
}) {
  const pictures = MASCOT_PICTURES[mood];
  const dot = size * 0.28;
  const still = useReduceMotion();
  const look = useMotion(still ? null : MOOD_MOTION[mood], size);
  const hop = useMotion(still || !hasSomething || mood === "calm" ? null : SAY_HOP, size);

  const rotate = Animated.add(look.tilt, hop.tilt).interpolate({ inputRange: [-45, 45], outputRange: ["-45deg", "45deg"] });
  const body = (
    <Animated.View
      style={{
        width: size,
        height: size,
        transformOrigin: "50% 100%",
        transform: [
          { translateY: Animated.add(look.bob, hop.bob) },
          { rotate },
          { scaleX: Animated.multiply(look.sx, hop.sx) },
          { scaleY: Animated.multiply(look.sy, hop.sy) },
        ],
      }}
    >
      <Image
        source={size <= CORNER_MAX ? pictures.corner : pictures.card}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
      {mood === "resting" && !still && <Zzz size={size} />}
      {hasSomething && (
        <View
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: theme.color.dot,
            borderWidth: 2,
            borderColor: theme.color.bg,
          }}
        />
      )}
    </Animated.View>
  );
  if (!onPress) return <View accessible={false} importantForAccessibility="no-hide-descendants">{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hasSomething ? "Companion, has something to say" : "Companion"}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.8 }]}
    >
      {body}
    </Pressable>
  );
}

const EASE = {
  sine: Easing.inOut(Easing.sin),
  up: Easing.out(Easing.quad),
  down: Easing.in(Easing.quad),
  bounce: Easing.bounce,
};

type MotionValues = { bob: Animated.Value; tilt: Animated.Value; sx: Animated.Value; sy: Animated.Value };

/** Plays a loop of steps on four values (back at rest when it stops); `null` keeps them at rest. */
function useMotion(steps: MotionStep[] | null, size: number): MotionValues {
  const v = useRef<MotionValues>({
    bob: new Animated.Value(0),
    tilt: new Animated.Value(0),
    sx: new Animated.Value(1),
    sy: new Animated.Value(1),
  }).current;
  useEffect(() => {
    const atRest = () => {
      v.bob.setValue(0);
      v.tilt.setValue(0);
      v.sx.setValue(1);
      v.sy.setValue(1);
    };
    atRest();
    if (!steps) return;
    const loop = Animated.loop(Animated.sequence(steps.map((step) => toAnimation(step, v, size))));
    loop.start();
    return () => {
      loop.stop();
      atRest();
    };
  }, [steps, size, v]);
  return v;
}

function toAnimation(step: MotionStep, v: MotionValues, size: number): Animated.CompositeAnimation {
  if ("pause" in step) return Animated.delay(step.pause);
  const timing = (value: Animated.Value, toValue: number) =>
    Animated.timing(value, { toValue, duration: step.ms, easing: EASE[step.ease], useNativeDriver: true });
  const to: Pose = step.to;
  const parts: Animated.CompositeAnimation[] = [];
  if (to.bob !== undefined) parts.push(timing(v.bob, to.bob * size));
  if (to.tilt !== undefined) parts.push(timing(v.tilt, to.tilt));
  if (to.sx !== undefined) parts.push(timing(v.sx, to.sx));
  if (to.sy !== undefined) parts.push(timing(v.sy, to.sy));
  return Animated.parallel(parts);
}

/** A few "z"s that float up over its head and fade, one after another (the resting look). */
function Zzz({ size }: { size: number }) {
  const rises = useRef(Array.from({ length: ZZZ.count }, () => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = rises.map((rise, i) =>
      Animated.sequence([
        Animated.delay(i * ZZZ.staggerMs),
        Animated.loop(
          Animated.sequence([
            Animated.timing(rise, { toValue: 1, duration: ZZZ.riseMs, easing: Easing.out(Easing.sin), useNativeDriver: true }),
            Animated.delay(ZZZ.loopMs - ZZZ.riseMs),
          ]),
        ),
      ]),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [rises]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: -size * 0.02, left: size * 0.6 }}>
      {rises.map((rise, i) => (
        <Animated.Text
          key={i}
          style={{
            position: "absolute",
            color: theme.color.primary,
            fontWeight: "800",
            fontSize: Math.max(9, size * (0.16 + 0.05 * i)),
            opacity: rise.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] }),
            transform: [
              { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.45] }) },
              { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.14] }) },
            ],
          }}
        >
          z
        </Animated.Text>
      ))}
    </View>
  );
}

function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setOn);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setOn);
    return () => sub.remove();
  }, []);
  return on;
}
