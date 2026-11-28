// Settings: the build label, "check for update now", and the API address (for a tunnel or a hotspot).
import { useState } from "react";
import Constants from "expo-constants";
import { router } from "expo-router";
import * as Updates from "expo-updates";
import { Text, TextInput } from "react-native";
import { api, apiUrl, setApiUrl } from "../lib/api.ts";
import { buildLabel } from "../lib/build.ts";
import { setUser, useUser } from "../lib/session.ts";
import { NOTICE } from "../lib/move-together.ts";
import { Button, Card, Muted, Notice, Screen, colors } from "../lib/ui.tsx";

const extra = (Constants.expoConfig?.extra ?? {}) as { variant?: string; commit?: string };

export default function Settings() {
  const me = useUser();
  const [url, setUrl] = useState(apiUrl());
  const [status, setStatus] = useState<string | null>(null);

  const label = buildLabel({
    variant: extra.variant ?? "unknown",
    commit: extra.commit ?? "unknown",
    updateId: Updates.updateId,
    channel: Updates.channel,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
    createdAt: Updates.createdAt,
  });

  async function checkForUpdate() {
    if (!Updates.isEnabled) return setStatus("Updates are off in this build (development variant, or no EAS project yet).");
    setStatus("Checking…");
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) return setStatus("Up to date.");
      setStatus("Downloading…");
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch (e) {
      setStatus(`Update failed: ${(e as Error).message}`);
    }
  }

  async function testApi() {
    setApiUrl(url);
    try {
      const h = await api().health();
      setStatus(`API ok: db ${h.db}, model ${h.model}, commit ${h.commit}`);
    } catch (e) {
      setStatus(`API unreachable: ${(e as Error).message}`);
    }
  }

  return (
    <Screen>
      <Card>
        <Muted>Build</Muted>
        <Text selectable style={{ fontSize: 16, fontWeight: "600" }}>{label}</Text>
      </Card>
      <Button title="Check for update now" variant="secondary" onPress={checkForUpdate} />
      <Card>
        <Muted>API address</Muted>
        <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10 }} />
      </Card>
      <Button title="Save and test the API" variant="secondary" onPress={testApi} />
      {me && <Button title={`Stop acting as ${me.name}`} variant="secondary" onPress={() => {
            setUser(null);
            // Home has no back button any more: return to the picker.
            if (router.canDismiss()) router.dismissAll();
          }}
        />}
      {status && <Muted>{status}</Muted>}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
