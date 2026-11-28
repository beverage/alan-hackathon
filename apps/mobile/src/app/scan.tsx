// QR scanner. QR codes carry a link, so a phone without the app lands on the landing page; in the app, the link's
// path is shown. Move Together: a friend's /f/<code> link (the QR on their Check in screen or Profile) checks you both
// in when you both booked a session open now, and otherwise adds them as a friend. There is no venue sticker.
import { useState } from "react";
import { router } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Text, View } from "react-native";
import { ApiCallError } from "@base/shared";
import { api } from "../lib/api.ts";
import { addFriendByCode } from "../lib/friends.ts";
import { NOTICE, friendCode, last } from "../lib/move-together.ts";
import { Mascot } from "../lib/mascot.tsx";
import { playScanSound } from "../lib/sound.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../lib/ui.tsx";

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<string | null>(null);
  const [friendSaid, setFriendSaid] = useState<string | null>(null);
  const me = useUser();

  async function friendScanned(code: string) {
    if (!me) return setFriendSaid("Choose who this phone is first, then scan again.");
    try {
      last.checkIn = await api().checkIn({ memberId: me.id, method: "friend", code });
      playScanSound(); // checked in
      return router.replace("/together");
    } catch (e) {
      // 409: no session you both booked is open now, so the scan adds a friend instead.
      if (!(e instanceof ApiCallError && e.status === 409)) return setFriendSaid((e as Error).message);
    }
    setFriendSaid((await addFriendByCode(me.id, code)).said);
  }

  if (!permission) return null;
  if (!permission.granted)
    return (
      <Screen>
        <Mascot mood="sporty" hasSomething={false} size={96} />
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
            playScanSound(); // the scan read a code (the sound includes a light tap)
            const code = friendCode(data);
            if (code) void friendScanned(code);
          }}
        />
          <View style={{ backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Mascot mood="sporty" hasSomething={false} size={96} />
            <View style={{ flex: 1 }}>
              <Notice>{NOTICE}</Notice>
            </View>
          </View>
        </View>
      ) : (
        <Screen>
          <Mascot mood="sporty" hasSomething={false} size={96} />
          <Card>
            <Muted>Scanned</Muted>
            <Text selectable style={{ fontSize: 16 }}>{scanned}</Text>
            {friendCode(scanned) && <Muted>{friendSaid ?? "Checking you in together…"}</Muted>}
          </Card>
          <Button title="Scan again" onPress={() => {
              setFriendSaid(null);
              setScanned(null);
            }} />
          <Notice>{NOTICE}</Notice>
        </Screen>
      )}
    </View>
  );
}
