// QR scanner. What was scanned is shown. Move Together: a friend's f/<code> link (the QR on their Check in screen or
// Profile) checks you both in when you both booked a session open now, and otherwise adds them as a friend. The same
// link opens the app from the iPhone camera, on the f/[code] screen. There is no venue sticker.
import { useState } from "react";
import { router } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Text, View } from "react-native";
import { meetFriend } from "../lib/friends.ts";
import { NOTICE, friendCode } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { playScanSound } from "../lib/sound.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../lib/ui.tsx";

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<string | null>(null);
  const [friendSaid, setFriendSaid] = useState<string | null>(null);
  const me = useUser();

  async function friendScanned(code: string) {
    if (!me) return setFriendSaid("Choose who this phone is first, then scan again.");
    const said = await meetFriend(me.id, code);
    if (said === null) return router.replace("/together");
    setFriendSaid(said);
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
            playScanSound();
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
