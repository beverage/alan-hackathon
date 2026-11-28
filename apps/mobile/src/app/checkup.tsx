// The weekly check-up (spec 5): a pain score and a few words (the keyboard's dictation works). Shell — owner: screens.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { CheckupResult } from "@base/shared";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen, colors } from "../lib/ui.tsx";

export default function Checkup() {
  const me = useUser();
  const [pain, setPain] = useState(3);
  const [words, setWords] = useState("");
  const [result, setResult] = useState<CheckupResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!me) return;
    try {
      setResult(await api().createCheckup({ memberId: me.id, pain, words }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (result)
    return (
      <Screen>
        <Card>
          <Text style={{ fontSize: 18 }}>{result.message}</Text>
          <Muted>{result.whoSees}</Muted>
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <Text style={{ fontSize: 16 }}>Pain this week, 0 to 10</Text>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Button title="−" disabled={pain <= 0} onPress={() => setPain(pain - 1)} />
        </View>
        <Text style={{ fontSize: 28, fontWeight: "700", minWidth: 40, textAlign: "center" }}>{pain}</Text>
        <View style={{ flex: 1 }}>
          <Button title="+" disabled={pain >= 10} onPress={() => setPain(pain + 1)} />
        </View>
      </View>
      <TextInput
        value={words}
        onChangeText={setWords}
        multiline
        placeholder="How did it go?"
        style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: colors.card, fontSize: 16, minHeight: 100 }}
      />
      <Muted>Your clinician sees this answer. Your friends never do.</Muted>
      <Button title="Send" disabled={!me} onPress={send} />
      {error && <Muted>{error}</Muted>}
    </Screen>
  );
}
