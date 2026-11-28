// Home (spec 3, thryve-plan T3): plan progress, Berries, signal cards, invitations, friends. Shell — owner: screens.
import { router } from "expo-router";
import { Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Home() {
  const me = useUser();
  const { data: home, error } = usePoll(() => (me ? api().memberHome(me.id) : Promise.resolve(null)));
  const book = (sessionId: string) => router.push({ pathname: "/confirm", params: { sessionId } });

  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {home && (
        <>
          <Muted>{home.now.replace("T", " ")}</Muted>
          <Card>
            <Text style={{ fontSize: 18, fontWeight: "700" }}>{home.member.name}</Text>
            <Text>{home.berries} Berries</Text>
            {home.plan ? (
              <Muted>
                {home.plan.doneThisWeek} of {home.plan.weeklyDose} this week{home.plan.personalised ? "" : " · not personalised"}
              </Muted>
            ) : (
              <Muted>No plan yet</Muted>
            )}
          </Card>
          {home.cards.map((c) => (
            <Card key={c.signalId + c.audience}>
              <Text>{c.text}</Text>
              {c.sessionId && <Button title={c.audience === "friend" ? "Invite" : "Join"} onPress={() => book(c.sessionId!)} />}
            </Card>
          ))}
          {home.invitations.map((i) => (
            <Card key={i.id}>
              <Text>{i.text}</Text>
              <Button title="Join" onPress={() => book(i.sessionId)} />
              <Muted>Not this week</Muted>
            </Card>
          ))}
          {home.friends.map((f) => (
            <Card key={f.id}>
              <Text>{f.name}</Text>
              <Muted>{f.paused ? "Streak paused" : `${f.streakWeeks} weeks · ×${f.multiplier}`}</Muted>
            </Card>
          ))}
        </>
      )}
      <Button title="Sessions today" onPress={() => router.push("/sessions")} />
      <Button title="Check in" onPress={() => router.push("/check-in")} />
      <Button title="Weekly check-up" onPress={() => router.push("/checkup")} />
      <Button title="Profile" onPress={() => router.push("/profile")} />
      <Muted>{NOTICE}</Muted>
    </Screen>
  );
}
