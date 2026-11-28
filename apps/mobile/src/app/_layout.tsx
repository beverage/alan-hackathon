import { useEffect, useState } from "react";
import { Link, Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, Pressable, Text } from "react-native";
import { PrivateStepsProvider } from "../lib/private-steps.tsx";
import { loadApiUrl } from "../lib/api.ts";
import { loadUser } from "../lib/session.ts";
import { colors } from "../lib/ui.tsx";

/** The companion's three pages open as sheets over it: swipe down or "Done" puts one away. */
const sheet = {
  presentation: "modal" as const,
  headerRight: () => (
    <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.back()}>
      <Text style={{ color: colors.accent, fontSize: 17, fontWeight: "600" }}>Done</Text>
    </Pressable>
  ),
};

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
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: "Choose a profile",
            // Before a member is picked there are no pages yet: the API address is reached from here.
            headerRight: () => (
              <Link href="/settings">
                <Text style={{ color: colors.accent }}>Settings</Text>
              </Link>
            ),
          }}
        />
        <Stack.Screen name="notes/index" options={{ title: "Notes" }} />
        <Stack.Screen name="notes/[id]" options={{ title: "Note" }} />
        <Stack.Screen name="scan" options={{ title: "Scan" }} />
        <Stack.Screen name="f/[code]" options={{ title: "A friend's code" }} />
        <Stack.Screen name="record" options={{ title: "Hold to talk" }} />
        <Stack.Screen name="settings" options={{ title: "Settings" }} />
        <Stack.Screen name="home" options={{ title: "Move Together" }} />
        <Stack.Screen name="sessions" options={{ title: "Today" }} />
        <Stack.Screen name="confirm" options={{ title: "Your session" }} />
        <Stack.Screen name="session" options={{ title: "Session" }} />
        <Stack.Screen name="check-in" options={{ title: "Check in" }} />
        <Stack.Screen name="together" options={{ title: "" }} />
        <Stack.Screen name="companion" options={Platform.OS === "android" ? {
          presentation: "transparentModal", headerShown: false, animation: "fade",
          contentStyle: { backgroundColor: "transparent" },
        } : {
          title: "Mo", presentation: "formSheet", sheetAllowedDetents: [0.55, 1],
          sheetGrabberVisible: true, sheetExpandsWhenScrolledToEdge: true,
        }} />
        <Stack.Screen name="memory" options={{ title: "What it remembers", ...sheet }} />
        <Stack.Screen name="feed" options={{ title: "Feed" }} />
        <Stack.Screen name="actions" options={{ title: "What I did for you", ...sheet }} />
        <Stack.Screen name="mandate" options={{ title: "What I may do for you", ...sheet }} />
        <Stack.Screen name="profile" options={{ title: "Profile" }} />
      </Stack>
    </PrivateStepsProvider>
  );
}
