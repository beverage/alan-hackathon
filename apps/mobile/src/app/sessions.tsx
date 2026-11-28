// The session list (spec 2): ranked sessions with friends going and both reasons. Owner: screens.
// No "spots left": a count of places reads as a countdown (tone check).
import { router } from "expo-router";
import { Text, View } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, longDate, price } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { AvatarStack, Body, Muted, Notice, Pill, PressableCard, Problem, Row, Screen, Title, theme } from "../lib/ui.tsx";

export default function Sessions() {
  const me = useUser();
  const { data: list, error } = usePoll(() => (me ? api().sessions(me.id) : Promise.resolve(null)));
  // Whether she has an approved plan decides the subtitle, not who ranked the list.
  const { data: home } = usePoll(() => (me ? api().memberHome(me.id) : Promise.resolve(null)), 30_000);
  const c = theme.color;
  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {list && (
        <View style={{ gap: 4 }}>
          <Muted>{longDate(list.date)}</Muted>
          <Title>Picked for you</Title>
          <Muted>{home?.plan?.personalised ? "Inside your approved plan" : "General suggestions, not personalised yet"}</Muted>
        </View>
      )}
      {list?.items.map(({ session: s, friendsGoing, friendNames, privateReason, sharedReason }) => (
        <PressableCard
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={`${s.start}, ${s.name}`}
          onPress={() => router.push({ pathname: "/confirm", params: { sessionId: s.id } })}
        >
          <Row style={{ gap: 14, alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, color: c.text }}>{s.start}</Text>
              <Body style={{ fontWeight: theme.font.weight.bold }}>{s.name}</Body>
              <Muted>
                {s.area} · {s.durationMin} min · {price(s.priceEur)}
              </Muted>
            </View>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              {friendsGoing > 0 ? (
                <>
                  {friendNames.length > 0 && <AvatarStack names={friendNames} />}
                  <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: c.primary }}>
                    {friendsGoing === 1 ? "1 friend" : `${friendsGoing} friends`}
                  </Text>
                </>
              ) : (
                <Muted style={{ color: c.textTertiary }}>No friends yet</Muted>
              )}
            </View>
          </Row>
          <Pill tone="good">{privateReason}</Pill>
          <Muted>Friends see: {sharedReason}</Muted>
        </PressableCard>
      ))}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
