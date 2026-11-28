// Demo-user picker: there is no login, each phone picks who it acts as.
import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { selectableProfiles } from "../lib/profiles.ts";
import { api } from "../lib/api.ts";
import { setUser, useUser } from "../lib/session.ts";
import { NOTICE } from "../lib/move-together.ts";
import { Avatar, Button, Card, Muted, Notice, Row, Screen } from "../lib/ui.tsx";

export default function Picker() {
  const { data: users, error } = usePoll(() => api().users(), 10_000);
  const me = useUser();
  return (
    <Screen>
      {error && <Muted>Can&apos;t reach the API ({error.message}). Check the address in Settings.</Muted>}
      {selectableProfiles(users ?? []).map((u) => (
        <Pressable accessibilityRole="button" accessibilityLabel={u.name} accessibilityState={{ selected: me?.id === u.id }} key={u.id} onPress={() => { setUser(u); router.push(u.role === "member" ? "/home" : "/notes"); }}>
          <Card>
            <Row style={{ gap: 12 }}><Avatar name={u.name} /><Text style={{ fontSize: 18, fontWeight: me?.id === u.id ? "700" : "400" }}>{u.name}</Text></Row>
            <Muted>{u.role}</Muted>
          </Card>
        </Pressable>
      ))}
      <Button title="Notes (the base slice)" onPress={() => router.push("/notes")} />
      <Button title="Scan a code" onPress={() => router.push("/scan")} />
      <Button title="Hold to talk" onPress={() => router.push("/record")} />
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
