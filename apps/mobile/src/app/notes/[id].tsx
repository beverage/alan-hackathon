// Detail shell.
import { useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../../lib/api.ts";
import { NOTICE } from "../../lib/move-together.ts";
import { Card, Muted, Notice, Screen } from "../../lib/ui.tsx";

export default function NoteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: notes } = usePoll(() => api().notes());
  const note = notes?.find((n) => n.id === id);
  return (
    <Screen>
      {!notes && <Muted>Loading…</Muted>}
      {notes && !note && <Muted>Not found.</Muted>}
      {note && (
        <Card>
          <Text style={{ fontSize: 20, fontWeight: "600" }}>{note.text}</Text>
          <Text style={{ fontSize: 16 }}>{note.reply ?? "…"}</Text>
          <Muted>{note.userId} · {note.createdAt.replace("T", " ")}</Muted>
        </Card>
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
