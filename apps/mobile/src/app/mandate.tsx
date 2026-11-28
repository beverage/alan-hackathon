// "What I may do for you" (companion.md, section 12): one row per action, "just do it", "ask me first" or "never".
// Rows that can't be raised show no "just do it". Shell — owner: screens.
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { Mandate, MandateLevel } from "@base/shared";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

const words: Record<MandateLevel, string> = { auto: "Just do it", ask: "Ask me first", never: "Never" };

export default function MandateScreen() {
  const me = useUser();
  const [m, setM] = useState<Mandate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<Mandate>) => p.then(setM).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (me) void run(api().mandate(me.id));
  }, [me]);

  return (
    <Screen>
      {error && <Muted>{error}</Muted>}
      {m?.entries
        .filter((e) => e.action !== "propose")
        .map((e) => (
          <Card key={e.action}>
            <Text style={{ fontWeight: "700" }}>{e.action.replace(/_/g, " ")}</Text>
            <Muted>
              {words[e.level]}
              {e.standing ? ` · ${e.standing.label}` : ""}
            </Muted>
            {e.action !== "contact_doctor" && (
              <View style={{ flexDirection: "row", gap: 6 }}>
                {(["auto", "ask", "never"] as const)
                  .filter((l) => l !== e.level && (l !== "auto" || e.canRaise))
                  .map((l) => (
                    <Button key={l} title={words[l]} onPress={() => me && void run(api().updateMandate(me.id, { action: e.action, level: l }))} />
                  ))}
              </View>
            )}
          </Card>
        ))}
    </Screen>
  );
}
