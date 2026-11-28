// Profile (spec 3, mandatory): Berries, sessions this month, friends, the member's code, sharing, nudges to friends
// and incognito (companion.md, section 3). Owner: screens.
// No "Best streak": each pair shows its own streak and nothing ranks friends (tone check). The code stays as text:
// a QR needs react-native-svg, which is not in the app. "Scan a friend" waits until a scanned code can add a friend.
import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import type { UpdateSharing } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import {
  Avatar,
  Body,
  Card,
  Divider,
  Heading,
  Label,
  Multiplier,
  Muted,
  Notice,
  PauseIcon,
  Problem,
  Row,
  Screen,
  Section,
  Title,
  theme,
} from "../lib/ui.tsx";

type Setting = keyof UpdateSharing;

export default function Profile() {
  const me = useUser();
  const { data: p, error } = usePoll(() => (me ? api().profile(me.id) : Promise.resolve(null)));
  // A switch moves at once; the poll catches up. A failed save puts it back.
  const [pending, setPending] = useState<Partial<Record<Setting, boolean>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    if (!p) return;
    setPending((prev) => {
      const left = Object.fromEntries(Object.entries(prev).filter(([k, v]) => p.member[k as Setting] !== v));
      return Object.keys(left).length === Object.keys(prev).length ? prev : left;
    });
  }, [p]);

  const value = (k: Setting) => pending[k] ?? p?.member[k] ?? false;

  async function change(k: Setting, next: boolean) {
    if (!p) return;
    setPending((prev) => ({ ...prev, [k]: next }));
    setSaveError(null);
    try {
      await api().updateSharing(p.member.id, { [k]: next });
    } catch (e) {
      setPending((prev) => {
        const rest = { ...prev };
        delete rest[k];
        return rest;
      });
      setSaveError((e as Error).message);
    }
  }

  const c = theme.color;
  const incognito = value("incognito");

  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {p && (
        <>
          <View style={{ alignItems: "center", gap: 10 }}>
            <Avatar name={p.member.name} size={88} />
            <Title>{p.member.name}</Title>
            {incognito && (
              <View style={{ backgroundColor: c.neutral, borderRadius: theme.radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ color: c.textSecondary, fontSize: theme.font.size.meta, fontWeight: theme.font.weight.bold }}>Incognito</Text>
              </View>
            )}
          </View>

          <Row style={{ gap: theme.space.gap, alignItems: "stretch" }}>
            <Stat value={String(p.berries)} label="Berries" />
            <Stat value={String(p.sessionsThisMonth)} label="Sessions this month" />
          </Row>

          <Card tone="primary" style={{ borderRadius: theme.radius.card, gap: 6 }}>
            <Label onPrimary>My code</Label>
            <Text selectable style={{ color: c.onPrimary, fontSize: theme.font.size.display, fontWeight: theme.font.weight.heavy, letterSpacing: 6 }}>
              {`${p.code.slice(0, 3)} ${p.code.slice(3)}`}
            </Text>
            <Muted onPrimary>Your code for adding friends.</Muted>
          </Card>

          <Section title="What friends see">
            <Card style={{ gap: 14 }}>
              <SwitchRow
                title="Share my sessions with friends"
                caption={
                  value("sharing")
                    ? "Friends see which sessions you are going to. Never your plan or how you feel."
                    : "Friends see nothing. Your sessions and Berries still count."
                }
                value={value("sharing")}
                onChange={(v) => void change("sharing", v)}
              />
              <Divider />
              <SwitchRow
                title="Friends may nudge me"
                caption={
                  value("nudgeFriends")
                    ? "A friend may be asked to invite you along. They never hear why."
                    : "Only you hear from the companion. Friends are never asked to invite you."
                }
                value={value("nudgeFriends")}
                onChange={(v) => void change("nudgeFriends", v)}
              />
              <Divider />
              <SwitchRow
                title="Incognito"
                caption={
                  incognito
                    ? "Friends see nothing of yours, and the companion stays quiet until you open it. Your sessions still earn Berries."
                    : "Take a quiet break whenever you like. Nothing is lost."
                }
                value={incognito}
                onChange={(v) => void change("incognito", v)}
              />
              {saveError && <Muted>That didn&apos;t save. Try again in a moment. ({saveError})</Muted>}
            </Card>
          </Section>

          {p.friends.length > 0 && (
            <Section title="Friends">
              <Card style={{ gap: 14 }}>
                {p.friends.map((f) => (
                  <Row key={f.id} style={{ gap: 12 }}>
                    <Avatar name={f.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: theme.font.weight.bold }}>{f.name}</Body>
                      <Row style={{ gap: 6 }}>
                        <Muted>{f.sessionsTogether === 1 ? "1 session together" : `${f.sessionsTogether} sessions together`}</Muted>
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

function SwitchRow({ title, caption, value, onChange }: { title: string; caption: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = theme.color;
  return (
    <Row style={{ gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Body style={{ fontWeight: theme.font.weight.bold }}>{title}</Body>
        <Muted>{caption}</Muted>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: c.primary, false: c.line }}
        thumbColor={c.surface}
        ios_backgroundColor={c.line}
        accessibilityLabel={title}
      />
    </Row>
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
