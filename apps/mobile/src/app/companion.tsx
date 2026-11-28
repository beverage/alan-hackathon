// The companion's card (companion.md, sections 4, 5 and 9): what it says first, one tap to answer, a 1 to 10 feeling
// when it asks, a few words when it offers (the keyboard's dictation works; hold-to-talk is in record.tsx).
// The toy itself, its dot and its voice line are the screens lane's. Shell — owner: screens.
import { router } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { AgentAction, AnswerResult, SayResult } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { COMPANION_LIMITS } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen, colors } from "../lib/ui.tsx";

export default function Companion() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().moment(me.id) : Promise.resolve(null)));
  const [feeling, setFeeling] = useState<number | null>(null);
  const [words, setWords] = useState("");
  const [result, setResult] = useState<AnswerResult | SayResult | null>(null);
  const [said, setSaid] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const moment = data?.moment ?? null;

  async function answer(choice: string) {
    if (!me || !moment) return;
    try {
      setResult(await api().answerMoment(me.id, { momentId: moment.id, choice, feeling: feeling ?? undefined, words: words || undefined }));
    } catch (e) {
      setSendError((e as Error).message);
    }
  }

  async function speak() {
    if (!me || !said) return;
    try {
      setResult(await api().say(me.id, { text: said }));
    } catch (e) {
      setSendError((e as Error).message);
    }
  }

  if (result)
    return (
      <Screen>
        <Card>
          <Text style={{ fontSize: 18 }}>{result.message}</Text>
          {result.help.map((h) => (
            <Text key={h} style={{ fontSize: 16, fontWeight: "700" }}>
              {h}
            </Text>
          ))}
          {"berries" in result && result.berries > 0 && <Muted>+{result.berries} Berries for answering</Muted>}
        </Card>
        {result.actions.map((a: AgentAction) => (
          <Card key={a.id}>
            <Text>{a.text}</Text>
            <Muted>{a.outcome}</Muted>
          </Card>
        ))}
        <Button title="What I did for you" onPress={() => router.push("/actions")} />
        <Button title="What the companion remembers" onPress={() => router.push("/memory")} />
      </Screen>
    );

  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {data && !moment && <Muted>Nothing to say right now.</Muted>}
      {moment && (
        <Card>
          <Text style={{ fontSize: 18 }}>{moment.text}</Text>
          {moment.feeling && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <Button key={n} title={feeling === n ? `[${n}]` : String(n)} onPress={() => setFeeling(n)} />
              ))}
            </View>
          )}
          {moment.words && (
            <TextInput
              value={words}
              onChangeText={setWords}
              multiline
              placeholder="A few words, if you like"
              style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: colors.card, fontSize: 16, minHeight: 80 }}
            />
          )}
          {moment.choices.map((c) => (
            <Button key={c.id} title={c.label} onPress={() => void answer(c.id)} />
          ))}
        </Card>
      )}
      <TextInput
        value={said}
        onChangeText={setSaid}
        placeholder="Tell the companion something"
        style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: colors.card, fontSize: 16 }}
      />
      <Button title="Send" disabled={!said} onPress={() => void speak()} />
      {sendError && <Muted>{sendError}</Muted>}
      <Muted>{COMPANION_LIMITS}</Muted>
      <Button title="What the companion remembers" onPress={() => router.push("/memory")} />
      <Button title="What I did for you" onPress={() => router.push("/actions")} />
      <Button title="What I may do for you" onPress={() => router.push("/mandate")} />
    </Screen>
  );
}
