// QR scanner. QR codes carry a link, so a phone without the app lands on the landing page; in the app, the link's
// path is shown (a pack routes it, e.g. a check-in).
import { useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Text, View } from "react-native";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<string | null>(null);

  if (!permission) return null;
  if (!permission.granted)
    return (
      <Screen>
        <Muted>The camera is needed to scan codes.</Muted>
        <Button title="Allow the camera" onPress={requestPermission} />
      </Screen>
    );

  return (
    <View style={{ flex: 1 }}>
      {scanned === null ? (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            setScanned(data);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }}
        />
      ) : (
        <Screen>
          <Card>
            <Muted>Scanned</Muted>
            <Text selectable style={{ fontSize: 16 }}>{scanned}</Text>
          </Card>
          <Button title="Scan again" onPress={() => setScanned(null)} />
        </Screen>
      )}
    </View>
  );
}
