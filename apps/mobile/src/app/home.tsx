// Home (spec 3, thryve-plan T3): plan progress, Berries, signal cards, invitations, friends. Owner: screens.
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { usePoll } from "@base/shared/poll";
import type { MemberHome } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import {
  Avatar,
  Berries,
  Body,
  Card,
  ChoiceRow,
  Heading,
  Label,
  Multiplier,
  Muted,
  Notice,
  PauseIcon,
  PlanBars,
  Problem,
  Row,
  Screen,
  Section,
  Title,
  theme,
} from "../lib/ui.tsx";

export default function Home() {
  const me = useUser();
  const { data: home, error } = usePoll(() => (me ? api().memberHome(me.id) : Promise.resolve(null)));
  // "Not this week" puts a card away on this phone only; nothing is sent and nobody is told.
  const [putAway, setPutAway] = useState<Set<string>>(new Set());
  const away = (key: string) => setPutAway((prev) => new Set(prev).add(key));
  const book = (sessionId: string) => router.push({ pathname: "/confirm", params: { sessionId } });

  const cards = home?.cards.filter((c) => !putAway.has(`card:${c.signalId}:${c.audience}`)) ?? [];
  const invitations = home?.invitations.filter((i) => !putAway.has(`inv:${i.id}`)) ?? [];

  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {home && (
        <>
          <Row style={{ gap: 12 }}>
            <Avatar name={home.member.name} size={44} />
            <View style={{ flex: 1 }}>
              <Muted>{longDate(home.now)}</Muted>
              <Title>Hi {home.member.name}</Title>
            </View>
            <Berries amount={home.berries} />
          </Row>

          <PlanCard plan={home.plan} />

          {cards.map((c) => (
            <Card key={c.signalId + c.audience}>
              <Body style={{ fontWeight: theme.font.weight.bold, fontSize: theme.font.size.lead }}>{c.text}</Body>
              {c.sessionId ? (
                <ChoiceRow
                  yes={c.audience === "friend" ? "Invite" : "Join"}
                  onYes={() => book(c.sessionId!)}
                  onNo={() => away(`card:${c.signalId}:${c.audience}`)}
                />
              ) : null}
            </Card>
          ))}

          {invitations.map((i) => (
            <Card key={i.id}>
              <Row style={{ gap: 12, alignItems: "flex-start" }}>
                <Avatar name={i.friendName} size={48} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Body style={{ fontWeight: theme.font.weight.bold, fontSize: theme.font.size.lead }}>{i.text}</Body>
                  <Muted>
                    {i.activity} · {i.start}
                  </Muted>
                </View>
              </Row>
              <ChoiceRow yes={`Join ${i.friendName}`} onYes={() => book(i.sessionId)} onNo={() => away(`inv:${i.id}`)} />
            </Card>
          ))}

          {home.friends.length > 0 && (
            <Section title="Going together">
              <Card style={{ gap: 14 }}>
                {home.friends.map((f) => (
                  <Row key={f.id} style={{ gap: 12 }}>
                    <Avatar name={f.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: theme.font.weight.bold }}>{f.name}</Body>
                      {f.paused ? (
                        <Row style={{ gap: 6 }}>
                          <PauseIcon />
                          <Muted>Paused, it&apos;s safe</Muted>
                        </Row>
                      ) : (
                        <Muted>Week {f.streakWeeks} together</Muted>
                      )}
                    </View>
                    <Multiplier value={f.multiplier} paused={f.paused} />
                  </Row>
                ))}
              </Card>
            </Section>
          )}
        </>
      )}

      <View style={{ gap: theme.space.gap }}>
        <Row style={{ gap: theme.space.gap }}>
          <Tile title="Sessions today" caption="Times and who is going" onPress={() => router.push("/sessions")} />
          <Tile title="Check in" caption="At the club's door" onPress={() => router.push("/check-in")} strong />
        </Row>
        <Row style={{ gap: theme.space.gap }}>
          <Tile title="Weekly check-up" caption="How your week went" onPress={() => router.push("/checkup")} />
          <Tile title="Profile" caption="Friends and Berries" onPress={() => router.push("/profile")} />
        </Row>
      </View>

      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

function PlanCard({ plan }: { plan: MemberHome["plan"] }) {
  if (!plan)
    return (
      <Card tone="tint">
        <Label>Your plan</Label>
        <Body>No plan yet</Body>
      </Card>
    );
  const { doneThisWeek: done, weeklyDose: dose } = plan;
  const footer =
    plan.status !== "approved"
      ? "Waiting for approval"
      : plan.personalised
        ? "The approved plan"
        : "General suggestions, not personalised yet";
  return (
    <Card tone="primary" style={{ padding: 20, gap: 12 }}>
      <Label onPrimary>Your plan this week</Label>
      <Heading onPrimary style={{ fontSize: theme.font.size.hero }}>
        {done === 0 ? `${dose} ${dose === 1 ? "session" : "sessions"} this week` : `${done} of ${dose} sessions`}
      </Heading>
      <PlanBars done={done} total={dose} onPrimary />
      <Muted onPrimary>{footer}</Muted>
    </Card>
  );
}

function Tile({ title, caption, onPress, strong = false }: { title: string; caption: string; onPress: () => void; strong?: boolean }) {
  const c = theme.color;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: 84,
          borderRadius: theme.radius.tile,
          padding: 14,
          justifyContent: "space-between",
          backgroundColor: strong ? c.primary : c.surface,
          ...(strong ? theme.shadow.button : theme.shadow.card),
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text style={{ fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: strong ? c.onPrimary : c.text }}>{title}</Text>
      <Text style={{ fontSize: theme.font.size.tiny, color: strong ? c.onPrimarySoft : c.textSecondary }}>{caption}</Text>
    </Pressable>
  );
}
