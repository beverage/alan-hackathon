// Success (spec 4, check 6): "You showed up together", the Berries with the formula, next week's multipliers,
// plan progress. Shows the last check-in this phone made. Owner: screens.
import { router } from "expo-router";
import { Text, View } from "react-native";
import { NOTICE, clock, last, names } from "../lib/move-together.ts";
import { Mascot } from "../lib/mascot.tsx";
import { useUser } from "../lib/session.ts";
import { AvatarStack, Body, Button, Card, Multiplier, Muted, Notice, PlanBars, Row, Screen, Title, theme } from "../lib/ui.tsx";

export default function Together() {
  const me = useUser();
  const r = last.checkIn;
  const c = theme.color;
  return (
    <Screen>
      {!r && (
        <Card>
          <Body>No check-in on this phone yet.</Body>
        </Card>
      )}
      {r && (
        <>
          <Card tone="primary" style={{ padding: 20, gap: 12 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <AvatarStack names={[me?.name ?? "You", ...r.together]} size={44} />
              <Mascot mood="happy" hasSomething={false} size={120} />
            </Row>
            <Title onPrimary style={{ fontSize: theme.font.size.display, lineHeight: 34 }}>
              {r.together.length ? "You showed up together" : "You showed up"}
            </Title>
            <Muted onPrimary style={{ fontSize: theme.font.size.small }}>
              {r.together.length ? `You and ${names(r.together)} · ` : ""}
              {clock(r.checkIn.at)}
            </Muted>
            <Sticker amount={r.berries.amount} />
            <Muted onPrimary style={{ fontSize: theme.font.size.small }}>{r.berries.formula}</Muted>
          </Card>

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
      {!r && <Button title="Home" onPress={() => router.replace("/home")} />}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** The Berries earned, as a sticker: tilted a little, with a solid edge at the bottom. */
function Sticker({ amount }: { amount: number }) {
  const c = theme.color;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        transform: [{ rotate: "-3deg" }],
        backgroundColor: c.sticker,
        borderRadius: 14,
        borderBottomWidth: 4,
        borderBottomColor: c.stickerEdge,
        paddingHorizontal: 16,
        paddingVertical: 8,
        marginVertical: 4,
      }}
    >
      <Text style={{ color: c.onGood, fontSize: theme.font.size.title, fontWeight: theme.font.weight.heavy }}>+{amount} Berries</Text>
    </View>
  );
}
