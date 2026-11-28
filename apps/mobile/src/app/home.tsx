// Home (spec 3, companion.md): plan progress, Berries, the companion with a dot when it has something to say,
// invitations, friends. Owner: screens (the toy in a corner is theirs).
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
  const { data: now } = usePoll(() => (me ? api().moment(me.id) : Promise.resolve(null)));
  // "Not this week" puts the card away here and tells the server, so that activity isn't offered again until Monday.
  // Nobody is told.
  const [putAway, setPutAway] = useState<Set<string>>(new Set());
  const book = (sessionId: string) => router.push({ pathname: "/confirm", params: { sessionId } });
  const openCompanion = () => router.push("/companion");
  const hasSomething = Boolean(now?.moment);

  const invitations = home?.invitations.filter((i) => !putAway.has(i.id)) ?? [];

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
            {/* ── TOY GOES HERE ─────────────────────────────────────────────────────────────────────────────────────
                When src/lib/toy.tsx exists, put the creature in this corner:
                  <Toy hasSomething={hasSomething} onPress={openCompanion} size={44} />
                and remove the CompanionEntry card below. Until then the card is the way in. */}
          </Row>

          <CompanionEntry hasSomething={hasSomething} onPress={openCompanion} />

          <PlanCard plan={home.plan} />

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
              <ChoiceRow
                yes={`Join ${i.friendName}`}
                onYes={() => book(i.sessionId)}
                onNo={() => {
                  setPutAway((prev) => new Set(prev).add(i.id));
                  if (me) api().declineInvitation(me.id, i.id).catch(() => {});
                }}
              />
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
          <Tile title="Feed" caption="What friends are up to" onPress={() => router.push("/feed")} />
          <Tile title="Profile" caption="Friends and Berries" onPress={() => router.push("/profile")} />
        </Row>
      </View>

      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** The way into the companion until the toy exists: a card with a dot when it has something to say. */
function CompanionEntry({ hasSomething, onPress }: { hasSomething: boolean; onPress: () => void }) {
  const c = theme.color;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hasSomething ? "Companion, has something to say" : "Companion"}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: c.primaryTint,
          borderRadius: theme.radius.card,
          padding: theme.space.card,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ width: 6, height: 8, borderRadius: 3, backgroundColor: c.onPrimary }} />
            <View style={{ width: 6, height: 8, borderRadius: 3, backgroundColor: c.onPrimary }} />
          </View>
        </View>
        {hasSomething && (
          <View
            style={{
              position: "absolute",
              top: -2,
              right: -2,
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: c.dot,
              borderWidth: 2,
              borderColor: c.primaryTint,
            }}
          />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: theme.font.weight.heavy }}>Companion</Body>
        <Muted>{hasSomething ? "Has something to say" : "Nothing new. Tap to open"}</Muted>
      </View>
      <Text style={{ color: c.primary, fontSize: theme.font.size.heading, fontWeight: theme.font.weight.heavy }}>›</Text>
    </Pressable>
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
