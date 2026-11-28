// The feed (companion.md, section 7): only what this member may see, newest first. Shell — owner: screens.
import { Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Card, Muted, Screen } from "../lib/ui.tsx";

export default function FeedScreen() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().feed(me.id) : Promise.resolve(null)));
  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {data?.items.map((i) => (
        <Card key={i.id}>
          <Text>{i.text}</Text>
          <Muted>{i.at.replace("T", " ").slice(0, 16)}</Muted>
        </Card>
      ))}
    </Screen>
  );
}
