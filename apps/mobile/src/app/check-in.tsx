// Check-in (spec 4): scan the club's sticker, or type the 6 digits under it. Owner: screens.
// The sticker's QR is a link (/c/<pattern id>); routing a scanned link here is the screens lane's job.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { CreateCheckIn } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE, last } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Input, Label, Muted, Notice, Problem, Row, Screen, theme } from "../lib/ui.tsx";

export default function CheckIn() {
  const me = useUser();
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(input: CreateCheckIn) {
    setBusy(true);
    try {
      last.checkIn = await api().checkIn(input);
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
      <CameraPanel />

      {sessionId && me && (
        <Button
          title="Check in to this session"
          disabled={busy}
          onPress={() => send({ memberId: me.id, method: "qr", sessionId })}
        />
      )}

      <Card>
        <Label>Camera not working? Type the code</Label>
        <Row style={{ gap: theme.space.gap }}>
          <Input
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="6 digits"
            accessibilityLabel="The 6-digit code under the sticker"
            style={{ flex: 1, minWidth: 0, fontSize: theme.font.size.big, fontWeight: theme.font.weight.bold, letterSpacing: 4 }}
          />
          <Button
            title="Enter code"
            disabled={!me || !/^\d{6}$/.test(code) || busy}
            onPress={() => me && send({ memberId: me.id, method: "code", code })}
            style={{ paddingHorizontal: 18 }}
          />
        </Row>
        <Muted>The code is printed under the sticker.</Muted>
      </Card>

      {error && <Problem>That didn&apos;t go through. Check the six digits and try again. ({error})</Problem>}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** The way to the camera: an indigo panel that opens the scanner. */
function CameraPanel() {
  const c = theme.color;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Scan the sticker" onPress={() => router.push("/scan")}>
      {({ pressed }) => (
        <Card tone="dark" style={{ alignItems: "center", paddingVertical: 28, gap: 14, opacity: pressed ? 0.9 : 1 }}>
          <Viewfinder line={c.onDarkSoft} fill={c.darkRaised} />
          <Text style={{ color: c.onDark, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, textAlign: "center" }}>
            Scan the sticker at the door
          </Text>
          <Text style={{ color: c.onDarkSoft, fontSize: theme.font.size.small, textAlign: "center", lineHeight: 20 }}>
            Each of you scans it. We&apos;ll know you came together.
          </Text>
          <View style={{ backgroundColor: c.onDark, borderRadius: theme.radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}>
            <Text style={{ color: c.primary, fontWeight: theme.font.weight.heavy, fontSize: theme.font.size.small }}>Open the camera</Text>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

/** Four corner brackets, drawn from borders: the camera's frame. */
function Viewfinder({ line, fill }: { line: string; fill: string }) {
  const size = 120;
  const arm = 30;
  const w = 4;
  const color = line;
  const corner = (pos: { top?: number; bottom?: number; left?: number; right?: number }) => ({
    position: "absolute" as const,
    width: arm,
    height: arm,
    borderColor: color,
    borderTopWidth: pos.top !== undefined ? w : 0,
    borderBottomWidth: pos.bottom !== undefined ? w : 0,
    borderLeftWidth: pos.left !== undefined ? w : 0,
    borderRightWidth: pos.right !== undefined ? w : 0,
    borderRadius: 6,
    ...pos,
  });
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={corner({ top: 0, left: 0 })} />
      <View style={corner({ top: 0, right: 0 })} />
      <View style={corner({ bottom: 0, left: 0 })} />
      <View style={corner({ bottom: 0, right: 0 })} />
      <View style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: fill }} />
      <View style={{ position: "absolute", left: 18, right: 18, height: 3, borderRadius: 2, backgroundColor: color }} />
    </View>
  );
}
