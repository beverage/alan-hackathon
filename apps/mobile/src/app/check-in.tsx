// Check-in (spec 4): scan the club's sticker, or type the 6 digits under it. Shell — owner: screens.
// The sticker's QR is a link (/c/<pattern id>); routing a scanned link here is the screens lane's job.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { TextInput } from "react-native";
import type { CreateCheckIn } from "@base/shared";
import { api } from "../lib/api.ts";
import { last } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Muted, Screen, colors } from "../lib/ui.tsx";

export default function CheckIn() {
  const me = useUser();
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function send(input: CreateCheckIn) {
    try {
      last.checkIn = await api().checkIn(input);
      router.replace("/together");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen>
      <Button title="Scan the sticker" onPress={() => router.push("/scan")} />
      {sessionId && me && (
        <Button title="Check in to this session" onPress={() => send({ memberId: me.id, method: "qr", sessionId })} />
      )}
      <Muted>Or type the code under the sticker</Muted>
      <TextInput
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6 digits"
        style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: colors.card, fontSize: 22 }}
      />
      <Button
        title="Check in"
        disabled={!me || !/^\d{6}$/.test(code)}
        onPress={() => me && send({ memberId: me.id, method: "code", code })}
      />
      {error && <Muted>{error}</Muted>}
    </Screen>
  );
}
