// QR scanner. QR codes carry a link, so a phone without the app lands on the landing page; in the app, the link's
// path is shown (a pack routes it, e.g. a check-in). Move Together: a club sticker's /c/<pattern> link opens Check in
// for that session on the day of the demo clock. A friend's /f/<code> link (their Profile QR) checks you both in when
// you both booked a session open now, and otherwise adds them as a friend.
import { useState } from "react";
import { router } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Text, View } from "react-native";
import { ApiCallError } from "@base/shared";
import { api } from "../lib/api.ts";
import { addFriendByCode } from "../lib/friends.ts";
import { NOTICE, friendCode, last, sessionIdFor, stickerPattern } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../lib/ui.tsx";

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [friendSaid, setFriendSaid] = useState<string | null>(null);
  const me = useUser();

  async function friendScanned(code: string) {
    if (!me) return setFriendSaid("Choose who this phone is first, then scan again.");
    try {
      last.checkIn = await api().checkIn({ memberId: me.id, method: "friend", code });
      return router.replace("/together");
    } catch (e) {
      // 409: no session you both booked is open now, so the scan adds a friend instead.
      if (!(e instanceof ApiCallError && e.status === 409)) return setFriendSaid((e as Error).message);
    }
    setFriendSaid((await addFriendByCode(me.id, code)).said);
  }

  async function openSticker(pattern: string) {
    try {
      const { now } = await api().demoClock();
      router.replace({ pathname: "/check-in", params: { sessionId: sessionIdFor(pattern, now) } });
    } catch (e) {
      setProblem((e as Error).message);
    }
  }

  if (!permission) return null;
  if (!permission.granted)
    return (
      <Screen>
        <Muted>The camera is needed to scan codes.</Muted>
        <Button title="Allow the camera" onPress={requestPermission} />
        <Notice>{NOTICE}</Notice>
      </Screen>
    );

  return (
    <View style={{ flex: 1 }}>
      {scanned === null ? (
        <View style={{ flex: 1 }}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (scanned !== null) return;
            setScanned(data);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            const pattern = stickerPattern(data);
            if (pattern) void openSticker(pattern);
            const code = friendCode(data);
            if (code) void friendScanned(code);
          }}
        />
          <View style={{ backgroundColor: colors.bg, paddingHorizontal: 20, paddingBottom: 28 }}>
            <Notice>{NOTICE}</Notice>
          </View>
        </View>
      ) : (
        <Screen>
          <Card>
            <Muted>Scanned</Muted>
            <Text selectable style={{ fontSize: 16 }}>{scanned}</Text>
            {stickerPattern(scanned) && !problem && <Muted>Opening check-in…</Muted>}
            {problem && <Muted>Couldn&apos;t open check-in ({problem}). Type the code under the sticker instead.</Muted>}
            {friendCode(scanned) && <Muted>{friendSaid ?? "Checking you in together…"}</Muted>}
          </Card>
          <Button title="Scan again" onPress={() => {
              setProblem(null);
              setFriendSaid(null);
              setScanned(null);
            }} />
          <Notice>{NOTICE}</Notice>
        </Screen>
      )}
    </View>
  );
}
