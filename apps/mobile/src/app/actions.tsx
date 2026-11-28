// "What I did for you" (companion.md, section 12): every action the companion took, asked or refused, newest first,
// with an undo while its window lasts. Owner: screens.
import { useState } from "react";
import { View } from "react-native";
import type { ActionLog } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Body, Button, Card, Muted, Notice, Problem, Row, Screen, theme } from "../lib/ui.tsx";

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
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {undoError && <Problem>That didn&apos;t go through. Try again in a moment. ({undoError})</Problem>}
      {log?.items.length === 0 && (
        <Card>
          <Body>Nothing yet.</Body>
        </Card>
      )}
      {log?.items.map((a) => (
        <Card key={a.id} style={{ gap: 8 }}>
          <Body>{a.text}</Body>
          <Row style={{ gap: 8, flexWrap: "wrap" }}>
            <Muted>
              {longDate(a.at)}, {clock(a.at)}
            </Muted>
            <View style={{ flex: 1 }} />
            {a.origin === "standing" && <Muted style={{ fontWeight: theme.font.weight.bold, color: theme.color.primary }}>standing booking</Muted>}
            <Muted style={{ fontWeight: theme.font.weight.bold, color: theme.color.text }}>{a.outcome}</Muted>
          </Row>
          {a.outcome === "done" && a.undoUntil && log.now <= a.undoUntil && (
            <Button title="Undo" variant="secondary" onPress={() => undo(a.id)} style={{ paddingVertical: 12 }} />
          )}
        </Card>
      ))}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
