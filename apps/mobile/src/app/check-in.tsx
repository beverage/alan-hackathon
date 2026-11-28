// Check-in (spec 4, decision 2026-11-28-1435): you check in by scanning each other's phones, never a sticker at the
// venue. One of you shows this code, the other scans it, and both are checked in to the session you both booked.
// That scan is the proof you came together. Owner: screens.
import { useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api, apiUrl } from "../lib/api.ts";
import { NOTICE, friendLink, last } from "../lib/move-together.ts";
import { Qr } from "../lib/qr.tsx";
import { Mascot } from "../lib/mascot.tsx";
import { playScanSound } from "../lib/sound.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Input, Label, Muted, Notice, Problem, Row, Screen, theme } from "../lib/ui.tsx";

export default function CheckIn() {
  const me = useUser();
  const { data: p } = usePoll(() => (me ? api().profile(me.id) : Promise.resolve(null)), 30_000);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!me) return;
    setBusy(true);
    try {
      last.checkIn = await api().checkIn({ memberId: me.id, method: "friend", code });
      playScanSound(); // checked in
      router.replace("/together");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const c = theme.color;
  return (
    <Screen>
      <View style={{ alignItems: "center" }}>
        <Mascot mood="sporty" hasSomething={false} size={96} />
      </View>
      <Card tone="dark" style={{ alignItems: "center", paddingVertical: 24, gap: 14 }}>
        <Text style={{ color: c.onDark, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, textAlign: "center" }}>
          Check in together
        </Text>
        <Text style={{ color: c.onDarkSoft, fontSize: theme.font.size.small, textAlign: "center", lineHeight: 20 }}>
          One of you shows this code, the other scans it. That&apos;s how we know you came together.
        </Text>
        {p ? (
          <View style={{ alignItems: "center", gap: 8 }}>
            <Qr value={friendLink(apiUrl(), p.code)} size={200} label={`QR code for your code ${p.code}`} />
            <Text style={{ color: c.onDark, fontSize: theme.font.size.big, fontWeight: theme.font.weight.bold, letterSpacing: 4 }}>
              {`${p.code.slice(0, 3)} ${p.code.slice(3)}`}
            </Text>
          </View>
        ) : (
          <Text style={{ color: c.onDarkSoft }}>Loading your code…</Text>
        )}
      </Card>

      <Button title="Scan your friend's code" onPress={() => router.push("/scan")} />

      <Card>
        <Label>Camera not working? Type your friend&apos;s code</Label>
        <Row style={{ gap: theme.space.gap }}>
          <Input
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="6 digits"
            accessibilityLabel="Your friend's 6-digit code"
            style={{ flex: 1, minWidth: 0, fontSize: theme.font.size.big, fontWeight: theme.font.weight.bold, letterSpacing: 4 }}
          />
          <Button
            title="Check in"
            disabled={!me || !/^\d{6}$/.test(code) || busy}
            onPress={send}
            style={{ paddingHorizontal: 18 }}
          />
        </Row>
        <Muted>It&apos;s under the QR on their Check in screen, and on their Profile.</Muted>
      </Card>

      {error && <Problem>{error}</Problem>}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
