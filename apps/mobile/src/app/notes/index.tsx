// List shell, and the phone end of the working slice: post a note, see the model's reply within one poll.
import { useState } from "react";
import { Link } from "expo-router";
import { Text, TextInput } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../../lib/api.ts";
import { useUser } from "../../lib/session.ts";
import { NOTICE } from "../../lib/move-together.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../../lib/ui.tsx";

export default function Notes() {
  const me = useUser();
  const { data: notes, error } = usePoll(() => api().notes());
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    if (!me) return;
    setSending(true);
    try {
      await api().createNote({ userId: me.id, text });
      setText("");
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <Muted>{me ? `Acting as ${me.name}` : "Pick a demo user first"}</Muted>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Write a note"
        style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: colors.card, fontSize: 16 }}
      />
      <Button title={sending ? "Sending…" : "Send"} disabled={!me || sending || !text.trim()} onPress={send} />
      {error && <Muted>{error.message}</Muted>}
      {notes?.map((n) => (
        <Link key={n.id} href={{ pathname: "/notes/[id]", params: { id: n.id } }}>
          <Card>
            <Text style={{ fontSize: 16, fontWeight: "600" }}>{n.text}</Text>
            <Muted>{n.reply ?? "…"}</Muted>
          </Card>
        </Link>
      ))}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
