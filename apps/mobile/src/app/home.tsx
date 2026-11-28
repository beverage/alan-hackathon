// Home (spec 3, companion.md): plan progress, Berries, the companion with a dot when it has something to say,
// invitations, friends. Owner: screens (the toy in a corner is theirs).
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { usePoll } from "@base/shared/poll";
import type { MemberHome } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE, blend, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Mascot } from "../lib/mascot.tsx";
import { Pager } from "../lib/pager.tsx";
import { WeeklyGoalTrail } from "../lib/weekly-goal-trail.tsx";
import Feed from "./feed.tsx";
import Settings from "./settings.tsx";
import {
  Avatar,
  Berries,
  Body,
  Button,
  Card,
  ChevronIcon,
  ChoiceRow,
  fieldFor,
  formatMultiplier,
  Heading,
  Label,
  Muted,
  Notice,
  PauseIcon,
  Problem,
  Row,
  Screen,
  theme,
  Title,
} from "../lib/ui.tsx";

// Home is the first of three pages swiped left and right: Home, Feed, Settings. The companion is not a page: its
// figure stands at the lower left, above the check-in bar, and opens it as a sheet.
export default function Home() {
  const me = useUser();
  const { data: now } = usePoll(() => (me ? api().moment(me.id) : Promise.resolve(null)));
  const hasSomething = Boolean(now?.moment);
  return (
    <Pager
      companion={{ hasSomething }}
      pages={[
        { label: "Home", render: () => <HomePage saying={now?.moment?.text} /> },
        { label: "Feed", mascot: true, render: () => <Feed /> },
        { label: "Settings", render: () => <Settings /> },
      ]}
    />
  );
}

function HomePage({ saying }: { saying?: string }) {
  const me = useUser();
  const { data: home, error } = usePoll(() => (me ? api().memberHome(me.id) : Promise.resolve(null)));
  // "Not this week" puts the card away here and tells the server, so that activity isn't offered again until Monday.
  // Nobody is told.
  const [putAway, setPutAway] = useState<Set<string>>(new Set());
  const book = (sessionId: string) => router.push({ pathname: "/confirm", params: { sessionId } });
  const openCompanion = () => router.push("/companion");
  const c = theme.color;

  const invitations = home?.invitations.filter((i) => !putAway.has(i.id)) ?? [];
  // The pair that leads the page: the longest streak still running, else the first friend.
  const lead = home ? ([...home.friends].filter((f) => !f.paused).sort((x, y) => y.streakWeeks - x.streakWeeks)[0] ?? home.friends[0]) : undefined;
  const others = home?.friends.filter((f) => f.id !== lead?.id) ?? [];

  return (
    <Screen
      footer={
        <View style={{ gap: 8 }}>
          {/* The companion, lower right, right above the check-in bar, with the start of what it has to say. A tap on
              either opens it as a sheet. */}
          <Row style={{ gap: 10, justifyContent: "flex-end" }}>
            {saying && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Your companion says: ${saying}`}
                onPress={openCompanion}
                style={{ flex: 1, backgroundColor: c.surface, borderRadius: theme.radius.bubble, borderBottomRightRadius: theme.radius.bubbleTail, paddingVertical: 10, paddingHorizontal: 14 }}
              >
                <Text numberOfLines={2} style={{ fontFamily: theme.font.family, fontSize: theme.font.size.body, lineHeight: 21, color: c.text }}>
                  {saying}
                </Text>
              </Pressable>
            )}
            <Mascot hasSomething={Boolean(saying)} onPress={openCompanion} size={60} />
          </Row>
          <Button
          accessibilityLabel="Check in together"
          onPress={() => router.push("/check-in")}
          style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, paddingLeft: 26, paddingRight: 8 }}
        >
          <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, color: c.onAction }}>Check in together</Text>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.text, alignItems: "center", justifyContent: "center" }}>
            <ChevronIcon color={c.action} />
          </View>
          </Button>
        </View>
      }
    >
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {home && (
        <>
          <Row style={{ gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Title>Hi {home.member.name}</Title>
              <Muted>{longDate(home.now)}</Muted>
            </View>
            <Berries amount={home.berries} />
          </Row>

          {lead && <Together me={home.member.name} friend={lead} />}

          {invitations.map((i) => (
            <Card key={i.id} style={{ backgroundColor: fieldFor(i.friendName) }}>
              <Row style={{ gap: 12, alignItems: "flex-start" }}>
                <Avatar name={i.friendName} size={52} ring />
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

          {others.map((f) => (
            <Row key={f.id} style={{ gap: 14, backgroundColor: fieldFor(f.name), borderRadius: theme.radius.pill, padding: 10, paddingRight: 22 }}>
              <Avatar name={f.name} size={56} ring />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, color: c.text }}>{f.name}</Text>
                <Muted>{f.paused ? "Paused, it's safe" : f.streakWeeks === 0 ? "No streak yet" : `Week ${f.streakWeeks} together`}</Muted>
              </View>
              {f.paused ? (
                <PauseIcon color={c.text} big />
              ) : (
                <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, color: c.text }}>×{formatMultiplier(f.multiplier)}</Text>
              )}
            </Row>
          ))}

          <PlanCard plan={home.plan} memberId={home.member.id} onBook={book} />
        </>
      )}

      <Row style={{ justifyContent: "center", gap: 8 }}>
        <Button title="Today's sessions" variant="text" onPress={() => router.push("/sessions")} />
        <Button title="Profile" variant="text" onPress={() => router.push("/profile")} />
      </Row>
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** The pair as two fields of colour, hers and the friend's: where they overlap is the streak. */
function Together({ me, friend }: { me: string; friend: MemberHome["friends"][number] }) {
  const c = theme.color;
  const { width } = useWindowDimensions();
  const d = Math.round(width * 0.84);
  const drop = 64;
  const big = friend.paused ? "Paused" : friend.streakWeeks > 0 ? `Week ${friend.streakWeeks}` : `With ${friend.name}`;
  const small = friend.paused ? `with ${friend.name}. It's safe.` : friend.streakWeeks > 0 ? `together with ${friend.name}` : "No streak yet";
  const portrait = { position: "absolute" as const, padding: 4, borderRadius: 60, backgroundColor: c.surface };
  return (
    <View
      accessible
      accessibilityLabel={`${big} ${small}`}
      style={{ height: d + drop, marginHorizontal: -theme.space.screen, overflow: "hidden" }}
    >
      <View style={{ position: "absolute", left: width - d * 0.78, top: drop, width: d, height: d, borderRadius: d / 2, backgroundColor: fieldFor(friend.name) }} />
      {/* Her field on top, clipped round; inside it, the friend's disc again in the colour the two make together. */}
      <View style={{ position: "absolute", left: -d * 0.22, top: 0, width: d, height: d, borderRadius: d / 2, backgroundColor: fieldFor(me), overflow: "hidden" }}>
        <View
          style={{ position: "absolute", left: width - d * 0.56, top: drop, width: d, height: d, borderRadius: d / 2, backgroundColor: blend(fieldFor(me), fieldFor(friend.name)) }}
        />
      </View>
      <View style={[portrait, { left: 22, top: 20 }]}>
        <Avatar name={me} size={96} />
      </View>
      <View style={[portrait, { right: 22, bottom: 20 }]}>
        <Avatar name={friend.name} size={96} />
      </View>
      <View style={{ position: "absolute", left: 16, right: 16, top: (d + drop) / 2 - 62, alignItems: "center" }}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: theme.font.family, fontSize: 84, lineHeight: 88, fontWeight: theme.font.weight.heavy, letterSpacing: -3, color: c.text }}
        >
          {big}
        </Text>
        <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.hero, fontWeight: theme.font.weight.bold, color: c.text }}>{small}</Text>
      </View>
      {!friend.paused && friend.streakWeeks > 0 && (
        <View style={{ position: "absolute", left: 22, bottom: 30, backgroundColor: c.surface, borderRadius: theme.radius.pill, paddingHorizontal: 16, paddingVertical: 9 }}>
          <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.heading, fontWeight: theme.font.weight.heavy, color: c.text }}>
            ×{formatMultiplier(friend.multiplier)} together
          </Text>
        </View>
      )}
    </View>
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
  if (plan.status === "approved" && plan.personalised && dose > 0) {
    return <WeeklyGoalTrail plan={plan} choose={() => router.push("/sessions")} />;
  }
  const footer =
    plan.status !== "approved"
      ? "Waiting for approval"
      : plan.personalised
        ? "The approved plan"
        : "General suggestions, not personalised yet";
  return (
    <Row style={{ gap: 12, paddingHorizontal: 6 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Heading>Your plan this week</Heading>
        <Muted>{footer}</Muted>
      </View>
      <Heading style={{ fontSize: theme.font.size.big }}>
        {done === 0 ? `${dose} ${dose === 1 ? "session" : "sessions"}` : `${done} of ${dose}`}
      </Heading>
    </Row>
  );
}
