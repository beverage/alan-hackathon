// "What I may do for you" (companion.md, section 12): one row per action, "just do it", "ask me first" or "never".
// Rows that can't be raised show no "just do it". Owner: screens.
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Mandate, MandateLevel } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Body, Card, Muted, Notice, Problem, Screen, theme } from "../lib/ui.tsx";

const words: Record<MandateLevel, string> = { auto: "Just do it", ask: "Ask me first", never: "Never" };
const LEVELS = ["auto", "ask", "never"] as const;

export default function MandateScreen() {
  const me = useUser();
  const [m, setM] = useState<Mandate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<Mandate>) => p.then(setM).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (me) void run(api().mandate(me.id));
  }, [me]);

  const c = theme.color;
  return (
    <Screen>
      {error && <Problem>That didn&apos;t go through. Try again in a moment. ({error})</Problem>}
      {m?.entries
        .filter((e) => e.action !== "propose")
        .map((e) => (
          <Card key={e.action}>
            <Body style={{ fontWeight: theme.font.weight.bold }}>{e.action.replace(/_/g, " ")}</Body>
            {e.standing && <Muted>{e.standing.label}</Muted>}
            {e.action === "contact_doctor" ? (
              <Muted>{words[e.level]}</Muted>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  gap: 4,
                  backgroundColor: c.surface,
                  borderWidth: theme.border.width,
                  borderColor: c.line,
                  borderRadius: theme.radius.buttonSmall,
                  padding: 4,
                }}
              >
                {LEVELS.filter((l) => l === e.level || l !== "auto" || e.canRaise).map((l) => {
                  const on = l === e.level;
                  return (
                    <Pressable
                      key={l}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      disabled={on}
                      onPress={() => me && void run(api().updateMandate(me.id, { action: e.action, level: l }))}
                      style={({ pressed }) => ({
                        flex: 1,
                        alignItems: "center",
                        paddingVertical: 10,
                        borderRadius: theme.radius.input - 4,
                        backgroundColor: on ? c.primary : pressed ? c.primaryTint : c.surface,
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: theme.font.family,
                          fontSize: theme.font.size.meta,
                          fontWeight: on ? theme.font.weight.heavy : theme.font.weight.semibold,
                          color: on ? c.onPrimary : c.textSecondary,
                        }}
                      >
                        {words[l]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
        ))}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
