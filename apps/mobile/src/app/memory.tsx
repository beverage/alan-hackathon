// What the companion remembers (companion.md, section 4): one line each, which she can delete. Editing a line is
// api().updateMemoryLine. Shell — owner: screens.
import { useEffect, useState } from "react";
import { Text } from "react-native";
import type { MemoryList } from "@base/shared";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Memory() {
  const me = useUser();
  const [list, setList] = useState<MemoryList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<MemoryList>) => p.then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (me) void run(api().memory(me.id));
  }, [me]);

  return (
    <Screen>
      {error && <Muted>{error}</Muted>}
      {list?.lines.length === 0 && <Muted>Nothing remembered.</Muted>}
      {list?.lines.map((l) => (
        <Card key={l.id}>
          <Text>{l.text}</Text>
          <Button title="Forget this" onPress={() => me && void run(api().deleteMemoryLine(me.id, l.id))} />
        </Card>
      ))}
    </Screen>
  );
}
