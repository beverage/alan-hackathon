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
import { Mascot } from "../lib/mascot.tsx";
import {
  Avatar,
  Berries,
  Body,
  Button,
  Card,
  ChoiceRow,
  Heading,
  Label,
  Multiplier,
  Muted,
  Notice,
  PauseIcon,
  PlanDots,
  Divider,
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
            <View style={{ flex: 1, gap: 2 }}>
              <Muted>{longDate(home.now)}</Muted>
              <Title>Hi {home.member.name}</Title>
              <View style={{ alignItems: "flex-start", marginTop: 4 }}>
                <Berries amount={home.berries} />
              </View>
            </View>
            <Mascot mood="idle" hasSomething={hasSomething} onPress={openCompanion} size={84} />
          </Row>

          <PlanCard plan={home.plan} memberId={home.member.id} onBook={book} />

          {invitations.map((i) => (
            <Card key={i.id} tone="good">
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
              <Card tone="streak" style={{ gap: 14 }}>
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
                        <Muted>{f.streakWeeks === 0 ? "No streak yet" : `Week ${f.streakWeeks} together`}</Muted>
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
          <Tile title="Check in" caption="Scan each other's phones" onPress={() => router.push("/check-in")} strong />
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

/** Before she has a plan (spec 5 of the mockup changes): today's first two sessions, marked as not personalised. */
function GeneralSuggestions({ memberId, onBook }: { memberId: string; onBook: (sessionId: string) => void }) {
  const c = theme.color;
  // Ranking asks the model, so this list refreshes every 30 seconds rather than every 2.
  const { data: list } = usePoll(() => api().sessions(memberId), 30_000);
  const top = list?.items.slice(0, 2) ?? [];
  return (
    <Card tone="tint" style={{ gap: 12 }}>
      <Label>Your plan</Label>
      <Body>No plan yet. Until there is one, these are general suggestions, not personalised.</Body>
      {top.map(({ session: s, friendsGoing }) => (
        <Pressable key={s.id} onPress={() => onBook(s.id)} accessibilityRole="button" accessibilityLabel={`${s.start}, ${s.name}`}>
          <Row style={{ gap: 12 }}>
            <Text style={{ fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: c.text }}>{s.start}</Text>
            <Body style={{ flex: 1 }}>{s.name}</Body>
            {friendsGoing > 0 && <Muted>{friendsGoing === 1 ? "1 friend" : `${friendsGoing} friends`}</Muted>}
          </Row>
        </Pressable>
      ))}
      <Button title="All of today's sessions" variant="secondary" onPress={() => router.push("/sessions")} />
    </Card>
  );
}

function PlanCard({ plan, memberId, onBook }: { plan: MemberHome["plan"]; memberId: string; onBook: (sessionId: string) => void }) {
  if (!plan) return <GeneralSuggestions memberId={memberId} onBook={onBook} />;
  const { doneThisWeek: done, weeklyDose: dose } = plan;
  const footer =
    plan.status !== "approved"
      ? "Waiting for approval"
      : plan.personalised
        ? "The approved plan"
        : "General suggestions, not personalised yet";
  return (
    <Card style={{ padding: 18, gap: 14 }}>
      <Row style={{ gap: 12, alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Heading>Your plan this week</Heading>
          <Muted>{footer}</Muted>
        </View>
        <Heading style={{ fontSize: theme.font.size.big }}>
          {done === 0 ? `${dose} ${dose === 1 ? "session" : "sessions"}` : `${done} of ${dose}`}
        </Heading>
      </Row>
      <Divider dashed />
      <PlanDots done={done} total={dose} />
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
          borderWidth: theme.border.width,
          borderColor: strong ? c.primary : c.line,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text style={{ fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: strong ? c.onPrimary : c.text }}>{title}</Text>
      <Text style={{ fontSize: theme.font.size.tiny, color: strong ? c.onPrimarySoft : c.textSecondary }}>{caption}</Text>
    </Pressable>
  );
}
