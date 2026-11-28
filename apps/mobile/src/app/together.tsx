// Success (spec 4, check 6): "You showed up together", the Berries with the formula, next week's multipliers,
// plan progress. Shows the last check-in this phone made. Owner: screens.
import { router } from "expo-router";
import { Text, View } from "react-native";
import { NOTICE, clock, last, names } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { AvatarStack, Berries, Body, Button, Card, Multiplier, Muted, Notice, PlanBars, Row, Screen, Title, theme } from "../lib/ui.tsx";

export default function Together() {
  const me = useUser();
  const r = last.checkIn;
  const c = theme.color;
  return (
    <Screen tone="primary">
      {!r && (
        <Card>
          <Body>No check-in on this phone yet.</Body>
        </Card>
      )}
      {r && (
        <>
          <View style={{ alignItems: "center", gap: 14, paddingTop: 12 }}>
            <View
              style={{
                width: 112,
                height: 112,
                borderRadius: 56,
                backgroundColor: c.primaryPressed,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.onPrimary, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: theme.font.size.number, fontWeight: theme.font.weight.heavy, color: c.primary }}>✓</Text>
              </View>
            </View>
            <AvatarStack names={[me?.name ?? "You", ...r.together]} size={48} />
            <Title onPrimary style={{ fontSize: theme.font.size.display, textAlign: "center" }}>
              {r.together.length ? "You showed up together" : "You showed up"}
            </Title>
            <Muted onPrimary style={{ fontSize: theme.font.size.small }}>
              {r.together.length ? `You and ${names(r.together)} · ` : ""}
              {clock(r.checkIn.at)}
            </Muted>
            <Berries amount={r.berries.amount} plus big caption={r.berries.formula} />
          </View>

          <Card style={{ gap: 14 }}>
            {r.pairs.map((p) => (
              <Row key={p.friendName} style={{ justifyContent: "space-between", gap: 12 }}>
                <Body style={{ fontWeight: theme.font.weight.bold, flex: 1 }}>With {p.friendName}</Body>
                <Multiplier value={p.multiplierNextWeek} prefix="next week " />
              </Row>
            ))}
            <Row style={{ justifyContent: "space-between", gap: 12 }}>
              <Muted style={{ fontSize: theme.font.size.small }}>Your plan this week</Muted>
              <Row style={{ gap: 10 }}>
                <PlanBars done={r.planProgress.done} total={r.planProgress.dose} />
                <Body style={{ fontWeight: theme.font.weight.heavy }}>
                  {r.planProgress.done} of {r.planProgress.dose}
                </Body>
              </Row>
            </Row>
            <Button title="Done" onPress={() => router.replace("/home")} />
          </Card>
        </>
      )}
      {!r && <Button title="Home" variant="onPrimary" onPress={() => router.replace("/home")} />}
      <Notice onPrimary>{NOTICE}</Notice>
    </Screen>
  );
}
