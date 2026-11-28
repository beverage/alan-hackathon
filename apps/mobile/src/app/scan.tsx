// QR scanner. QR codes carry a link, so a phone without the app lands on the landing page; in the app, the link's
// path is shown (a pack routes it, e.g. a check-in). Move Together: a club sticker's /c/<pattern> link opens Check in
// for that session on the day of the demo clock.
import { useState } from "react";
import { router } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Text, View } from "react-native";
import { api } from "../lib/api.ts";
import { NOTICE, sessionIdFor, stickerPattern } from "../lib/move-together.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../lib/ui.tsx";

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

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
          </Card>
          <Button title="Scan again" onPress={() => {
              setProblem(null);
              setScanned(null);
            }} />
          <Notice>{NOTICE}</Notice>
        </Screen>
      )}
    </View>
  );
}
