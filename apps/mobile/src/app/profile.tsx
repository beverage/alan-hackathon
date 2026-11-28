// Profile (spec 3, mandatory): Berries, sessions this month, friends, the member's code, sharing. Owner: screens.
// No "Best streak": each pair shows its own streak and nothing ranks friends (tone check). The code stays as text:
// a QR needs react-native-svg, which is not in the app. "Scan a friend" waits until a scanned code can add a friend.
import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Avatar, Body, Card, Heading, Label, Multiplier, Muted, Notice, PauseIcon, Problem, Row, Screen, Section, Title, theme } from "../lib/ui.tsx";

export default function Profile() {
  const me = useUser();
  const { data: p, error } = usePoll(() => (me ? api().profile(me.id) : Promise.resolve(null)));
  // The switch moves at once; the poll catches up. A failed save puts it back.
  const [pending, setPending] = useState<boolean | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    if (p && pending !== null && p.member.sharing === pending) setPending(null);
  }, [p, pending]);

  const c = theme.color;
  const sharing = pending ?? p?.member.sharing ?? false;

  async function setSharing(next: boolean) {
    if (!p) return;
    setPending(next);
    setSaveError(null);
    try {
      await api().updateSharing(p.member.id, { sharing: next });
    } catch (e) {
      setPending(null);
      setSaveError((e as Error).message);
    }
  }

  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {p && (
        <>
          <View style={{ alignItems: "center", gap: 10 }}>
            <Avatar name={p.member.name} size={88} />
            <Title>{p.member.name}</Title>
          </View>

          <Row style={{ gap: theme.space.gap, alignItems: "stretch" }}>
            <Stat value={String(p.berries)} label="Berries" />
            <Stat value={String(p.sessionsThisMonth)} label="Sessions this month" />
          </Row>

          <Card tone="primary" style={{ borderRadius: theme.radius.card, gap: 6 }}>
            <Label onPrimary>My code</Label>
            <Text
              selectable
              style={{ color: c.onPrimary, fontSize: theme.font.size.display, fontWeight: theme.font.weight.heavy, letterSpacing: 6 }}
            >
              {`${p.code.slice(0, 3)} ${p.code.slice(3)}`}
            </Text>
            <Muted onPrimary>Your code for adding friends.</Muted>
          </Card>

          <Card>
            <Row style={{ gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Body style={{ fontWeight: theme.font.weight.bold }}>Share my sessions with friends</Body>
                <Muted>
                  {sharing
                    ? "Friends see which sessions you are going to. Never your plan or how you feel."
                    : "Friends see nothing. Your sessions and Berries still count."}
                </Muted>
              </View>
              <Switch
                value={sharing}
                onValueChange={(v) => void setSharing(v)}
                trackColor={{ true: c.primary, false: c.line }}
                thumbColor={c.surface}
                ios_backgroundColor={c.line}
                accessibilityLabel="Share my sessions with friends"
              />
            </Row>
            {saveError && <Muted>That didn&apos;t save. Try again in a moment. ({saveError})</Muted>}
          </Card>

          {p.friends.length > 0 && (
            <Section title="Friends">
              <Card style={{ gap: 14 }}>
                {p.friends.map((f) => (
                  <Row key={f.id} style={{ gap: 12 }}>
                    <Avatar name={f.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: theme.font.weight.bold }}>{f.name}</Body>
                      <Row style={{ gap: 6 }}>
                        <Muted>
                          {f.sessionsTogether === 1 ? "1 session together" : `${f.sessionsTogether} sessions together`}
                        </Muted>
                        {f.paused && (
                          <>
                            <PauseIcon />
                            <Muted>paused</Muted>
                          </>
                        )}
                      </Row>
                    </View>
                    <Multiplier value={f.multiplier} paused={f.paused} />
                  </Row>
                ))}
              </Card>
            </Section>
          )}
        </>
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Heading style={{ fontSize: theme.font.size.big }}>{value}</Heading>
      <Muted>{label}</Muted>
    </Card>
  );
}
