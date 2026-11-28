import { useEffect, useState } from "react";
import { Link, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Text } from "react-native";
import { PrivateStepsProvider } from "../lib/private-steps.tsx";
import { loadApiUrl } from "../lib/api.ts";
import { loadUser } from "../lib/session.ts";
import { colors } from "../lib/ui.tsx";

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([loadApiUrl(), loadUser()]).finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    <PrivateStepsProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.fg,
          headerShadowVisible: false,
          headerRight: () => (
            <Link href="/settings">
              <Text style={{ color: colors.accent }}>Settings</Text>
            </Link>
          ),
        }}
      >
        <Stack.Screen name="index" options={{ title: "Choose a profile" }} />
        <Stack.Screen name="notes/index" options={{ title: "Notes" }} />
        <Stack.Screen name="notes/[id]" options={{ title: "Note" }} />
        <Stack.Screen name="scan" options={{ title: "Scan" }} />
        <Stack.Screen name="f/[code]" options={{ title: "A friend's code" }} />
        <Stack.Screen name="record" options={{ title: "Hold to talk" }} />
        <Stack.Screen name="settings" options={{ title: "Settings", headerRight: () => null }} />
        <Stack.Screen name="home" options={{ title: "Move Together" }} />
        <Stack.Screen name="sessions" options={{ title: "Today" }} />
        <Stack.Screen name="confirm" options={{ title: "Your session" }} />
        <Stack.Screen name="session" options={{ title: "Session" }} />
        <Stack.Screen name="check-in" options={{ title: "Check in" }} />
        <Stack.Screen name="together" options={{ title: "" }} />
        <Stack.Screen name="companion" options={{ title: "Mo", presentation: "formSheet", sheetAllowedDetents: [0.55, 1], sheetGrabberVisible: true, sheetExpandsWhenScrolledToEdge: true }} />
        <Stack.Screen name="memory" options={{ title: "What it remembers" }} />
        <Stack.Screen name="feed" options={{ title: "Feed" }} />
        <Stack.Screen name="actions" options={{ title: "What I did for you" }} />
        <Stack.Screen name="mandate" options={{ title: "What I may do for you" }} />
        <Stack.Screen name="profile" options={{ title: "Profile" }} />
      </Stack>
    </PrivateStepsProvider>
  );
}
