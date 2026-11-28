// The mascot (companion.md, section 9): a round, fluffy creature in a corner of the app. It looks the way the member
// probably feels (toy brief, "The looks"), has a dot when it has something to say, and opens the card on a tap. It never
// pops up or changes on its own. Each look has a small, slow movement (mascot-motion.ts); `calm` stays still; a soft hop
// while it has something to say; nothing moves with Reduce Motion on. Same props as <Toy> plus `mood`.
// Pictures are PNGs (no react-native-svg): `-small` is a simpler drawing for the corner, the other one for the card.
// Owner: screens.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Pressable, View } from "react-native";
import { MOOD_MOTION, SAY_HOP, type MascotMood, type MotionStep } from "./mascot-motion.ts";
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

/** At this size and below the simpler corner drawing reads better than the card one. */
const CORNER_MAX = 96;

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
  const scale = useRef(new Animated.Value(1)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    scale.setValue(1);
    bob.setValue(0);
    sway.setValue(0);
    const steps = MOOD_MOTION[mood];
    if (still || !steps) return;
    const loop = Animated.loop(Animated.sequence(steps.map((s) => toAnimation(s, { scale, bob, sway }, size))));
    loop.start();
    return () => loop.stop();
  }, [mood, still, size, scale, bob, sway]);

  useEffect(() => {
    hop.setValue(0);
    if (still || !hasSomething || mood === "calm") return;
    const loop = Animated.loop(Animated.sequence(SAY_HOP.map((s) => toAnimation(s, { scale, bob: hop, sway }, size))));
    loop.start();
    return () => loop.stop();
  }, [hasSomething, mood, still, size, scale, hop, sway]);

  const rotate = sway.interpolate({ inputRange: [-10, 10], outputRange: ["-10deg", "10deg"] });
  const body = (
    <Animated.View
      style={{ width: size, height: size, transform: [{ translateY: Animated.add(bob, hop) }, { rotate }, { scale }] }}
    >
      <Image
        source={size <= CORNER_MAX ? pictures.corner : pictures.card}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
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

function toAnimation(
  step: MotionStep,
  values: { scale: Animated.Value; bob: Animated.Value; sway: Animated.Value },
  size: number,
): Animated.CompositeAnimation {
  if ("pause" in step) return Animated.delay(step.pause);
  const toValue = step.prop === "bob" ? step.to * size : step.to;
  return Animated.timing(values[step.prop], { toValue, duration: step.ms, easing: EASE[step.ease], useNativeDriver: true });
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
