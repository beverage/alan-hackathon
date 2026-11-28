// "What I did for you" (companion.md, section 12): every action the companion took, asked or refused, newest first,
// with an undo while its window lasts. Shell — owner: screens.
import { useState } from "react";
import { Text } from "react-native";
import type { ActionLog } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Actions() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().actions(me.id) : Promise.resolve(null)));
  const [undone, setUndone] = useState<ActionLog | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const log = undone ?? data;
  const undo = (actionId: string) =>
    me && void api().undoAction(me.id, actionId).then(setUndone).catch((e: Error) => setUndoError(e.message));

  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {undoError && <Muted>{undoError}</Muted>}
      {log?.items.length === 0 && <Muted>Nothing yet.</Muted>}
      {log?.items.map((a) => (
        <Card key={a.id}>
          <Text>{a.text}</Text>
          <Muted>
            {a.at.replace("T", " ").slice(0, 16)} · {a.outcome}
            {a.origin === "standing" ? " · standing booking" : ""}
          </Muted>
          {a.outcome === "done" && a.undoUntil && log.now <= a.undoUntil && <Button title="Undo" onPress={() => undo(a.id)} />}
        </Card>
      ))}
    </Screen>
  );
}
