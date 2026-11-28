// The toy (companion.md, section 9): the companion as a small creature of our own, never Alan's mascot. It sits in a
// corner, blinks now and then, and hops with an orange dot when it has something to say. It never pops up on its own.
// Plain views and Animated, so no native module. With Reduce Motion on it stays still. Owner: screens.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, View } from "react-native";
import { theme } from "./ui.tsx";

const c = theme.color;

/** Without `onPress` it is only a picture (the companion card's face): no button, nothing for a screen reader. */
export function Toy({ hasSomething, onPress, size = 44 }: { hasSomething: boolean; onPress?: () => void; size?: number }) {
  const still = useReduceMotion();
  const blink = useRef(new Animated.Value(1)).current;
  const hop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(3200),
        Animated.timing(blink, { toValue: 0.1, duration: 80, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [still, blink]);

  useEffect(() => {
    hop.setValue(0);
    if (still || !hasSomething) return;
    const up = { toValue: -size * 0.12, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true };
    const down = { toValue: 0, duration: 260, easing: Easing.bounce, useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(hop, up), Animated.timing(hop, down), Animated.delay(1400)]));
    loop.start();
    return () => loop.stop();
  }, [still, hasSomething, hop, size]);

  const eye = { width: size * 0.13, height: size * 0.19, borderRadius: size * 0.07, backgroundColor: c.onPrimary };
  const dot = size * 0.3;

  const frame = { width: size, height: size * 1.15, justifyContent: "flex-end" as const };
  const body = (
    <Animated.View style={{ transform: [{ translateY: hop }] }}>
      {/* The sprout: a leaf the colour of a berry's stem. */}
      <View
        style={{
          position: "absolute",
          top: -size * 0.16,
          left: size * 0.44,
          width: size * 0.2,
          height: size * 0.2,
          backgroundColor: c.berryStem,
          borderTopLeftRadius: size * 0.2,
          borderBottomRightRadius: size * 0.2,
          transform: [{ rotate: "-20deg" }],
        }}
      />
      <View
        style={{
          width: size,
          height: size * 0.92,
          borderRadius: size * 0.46,
          backgroundColor: c.primary,
          alignItems: "center",
          justifyContent: "center",
          ...theme.shadow.button,
        }}
      >
        <Animated.View style={{ flexDirection: "row", gap: size * 0.17, marginTop: -size * 0.04, transform: [{ scaleY: blink }] }}>
          <View style={eye} />
          <View style={eye} />
        </Animated.View>
        <View style={{ flexDirection: "row", gap: size * 0.42, marginTop: size * 0.02 }}>
          <View style={{ width: size * 0.1, height: size * 0.06, borderRadius: size * 0.05, backgroundColor: c.berryLight }} />
          <View style={{ width: size * 0.1, height: size * 0.06, borderRadius: size * 0.05, backgroundColor: c.berryLight }} />
        </View>
      </View>
      {hasSomething && (
        <View
          style={{
            position: "absolute",
            top: -dot * 0.15,
            right: -dot * 0.15,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: c.dot,
            borderWidth: 2,
            borderColor: c.bg,
          }}
        />
      )}
    </Animated.View>
  );
  if (!onPress) return <View style={frame} accessible={false} importantForAccessibility="no-hide-descendants">{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hasSomething ? "Companion, has something to say" : "Companion"}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [frame, pressed && { opacity: 0.8 }]}
    >
      {body}
    </Pressable>
  );
}

export function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setOn);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setOn);
    return () => sub.remove();
  }, []);
  return on;
}
