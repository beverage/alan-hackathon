// Success (spec 4, check 6): "You showed up together", the Berries with the formula, next week's multipliers,
// plan progress. Shows the last check-in this phone made. Shell — owner: screens.
import { router } from "expo-router";
import { Text } from "react-native";
import { last } from "../lib/move-together.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Together() {
  const r = last.checkIn;
  return (
    <Screen>
      {!r && <Muted>No check-in yet</Muted>}
      {r && (
        <Card>
          <Text style={{ fontSize: 22, fontWeight: "700" }}>
            {r.together.length ? "You showed up together" : "You showed up"}
          </Text>
          {r.together.length > 0 && <Text>With {r.together.join(", ")}</Text>}
          <Text>
            +{r.berries.amount} Berries ({r.berries.formula})
          </Text>
          {r.pairs.map((p) => (
            <Muted key={p.friendName}>
              With {p.friendName}: next week ×{p.multiplierNextWeek}
            </Muted>
          ))}
          <Text>
            {r.planProgress.done} of {r.planProgress.dose} this week
          </Text>
        </Card>
      )}
      <Button title="Home" onPress={() => router.replace("/home")} />
    </Screen>
  );
}
