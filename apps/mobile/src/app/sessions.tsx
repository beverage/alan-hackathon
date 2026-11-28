// The session list (spec 2): ranked sessions with friends going and both reasons. Shell — owner: screens.
import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Card, Muted, Screen } from "../lib/ui.tsx";

export default function Sessions() {
  const me = useUser();
  const { data: list, error } = usePoll(() => (me ? api().sessions(me.id) : Promise.resolve(null)));
  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {list && <Muted>{list.date} · ranked by {list.rankedBy}</Muted>}
      {list?.items.map(({ session: s, friendsGoing, privateReason, sharedReason }) => (
        <Pressable key={s.id} onPress={() => router.push({ pathname: "/confirm", params: { sessionId: s.id } })}>
          <Card>
            <Text style={{ fontSize: 16, fontWeight: "600" }}>
              {s.start} · {s.name}
            </Text>
            <Muted>
              {s.area} · {s.durationMin} min · {s.priceEur} € · {s.spotsLeft} spots
            </Muted>
            {friendsGoing > 0 && <Text>{friendsGoing === 1 ? "1 friend" : `${friendsGoing} friends`}</Text>}
            <Text>{privateReason}</Text>
            <Muted>Friends see: {sharedReason}</Muted>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
