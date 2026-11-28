// The mascot (companion.md, section 9): a round, fluffy creature in a corner of the app. It looks the way the member
// probably feels (toy brief, "The looks"), has a dot when it has something to say, and opens the card on a tap. It never
// moves, pops up or changes on its own. Same props as <Toy> plus `mood`, so swapping one for the other is one line.
// Pictures are PNGs (no react-native-svg): `-small` is a simpler drawing for the corner, the other one for the card.
// Owner: screens.
import { Image, Pressable, View } from "react-native";
import { theme } from "./ui.tsx";

export type MascotMood = "idle" | "sporty" | "tired" | "resting" | "happy" | "calm";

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
  const body = (
    <View style={{ width: size, height: size }}>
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
    </View>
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
