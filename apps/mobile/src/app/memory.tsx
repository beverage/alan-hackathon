// What the companion remembers (companion.md, sections 4 and 13): one line each, newest first, which she can edit
// and delete.
// Owner: screens.
import { useEffect, useState } from "react";
import type { MemoryLine, MemoryList } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Body, Button, Card, Input, Label, Note, NoteText, Notice, Problem, Row, Screen, Title, theme } from "../lib/ui.tsx";

const KIND: Record<MemoryLine["kind"], string> = {
  activity: "Activity",
  hour: "Time of day",
  friend: "Friends",
  answer: "Your words",
};

export default function Memory() {
  const me = useUser();
  const [list, setList] = useState<MemoryList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const run = (p: Promise<MemoryList>) =>
    p
      .then((next) => {
        setList(next);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (me) void run(api().memory(me.id));
  }, [me]);

  async function save() {
    if (!me || !editing || !editing.text.trim()) return;
    await run(api().updateMemoryLine(me.id, editing.id, { text: editing.text.trim() }));
    setEditing(null);
  }

  return (
    <Screen>
      <Title>What your companion remembers</Title>
      <Note>
        <NoteText>Only you see this list. Change any line, or delete it and it is forgotten.</NoteText>
      </Note>
      {error && <Problem>That didn&apos;t go through. Try again in a moment. ({error})</Problem>}
      {list?.lines.length === 0 && (
        <Card>
          <Body>Nothing remembered.</Body>
        </Card>
      )}
      {[...(list?.lines ?? [])].sort((a, b) => b.at.localeCompare(a.at)).map((l) =>
        editing?.id === l.id ? (
          <Card key={l.id}>
            <Label>{KIND[l.kind]}</Label>
            <Input
              value={editing.text}
              onChangeText={(text) => setEditing({ id: l.id, text })}
              maxLength={200}
              multiline
              autoFocus
              accessibilityLabel="Change this line"
            />
            <Row style={{ gap: theme.space.gap }}>
              <Button title="Save" disabled={!editing.text.trim()} onPress={() => void save()} style={{ flex: 1, paddingVertical: 12 }} />
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(null)} style={{ flex: 1, paddingVertical: 12 }} />
            </Row>
          </Card>
        ) : (
          <Card key={l.id}>
            <Label>{KIND[l.kind]}</Label>
            <Body>{l.text}</Body>
            <Row style={{ gap: 4 }}>
              <Button title="Change" variant="text" onPress={() => setEditing({ id: l.id, text: l.text })} style={{ paddingHorizontal: 0 }} />
              <Button
                title="Forget this"
                variant="text"
                onPress={() => me && void run(api().deleteMemoryLine(me.id, l.id))}
                style={{ paddingHorizontal: 12 }}
              />
            </Row>
          </Card>
        ),
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
