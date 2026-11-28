// The feed (companion.md, section 7): only what this member may see, newest first. Owner: screens.
// Each line says who else can see it, so the privacy rules are visible on the screen itself.
import { Fragment } from "react";
import { View } from "react-native";
import type { FeedItem } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Body, Card, Heading, Muted, Notice, PauseIcon, Problem, Row, Screen, theme } from "../lib/ui.tsx";

const WHO: Record<FeedItem["audience"], string> = {
  member: "Only you",
  pair: "You two",
  friends: "Friends",
  involved: "Those involved",
  nearby: "Nearby",
};

export default function FeedScreen() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().feed(me.id) : Promise.resolve(null)));
  // Newest first, whatever order the route gives.
  const items = [...(data?.items ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {data && items.length === 0 && (
        <Card>
          <Body>Nothing here yet.</Body>
        </Card>
      )}
      {items.map((i, n) => {
        const day = i.at.slice(0, 10);
        const newDay = n === 0 || items[n - 1]!.at.slice(0, 10) !== day;
        return (
          <Fragment key={i.id}>
            {newDay && <Heading style={{ marginTop: n === 0 ? 0 : 6 }}>{longDate(day)}</Heading>}
            <Card style={{ gap: 8 }}>
              <Row style={{ gap: 8, alignItems: "flex-start" }}>
                {i.kind === "streak_paused" && (
                  <View style={{ paddingTop: 5 }}>
                    <PauseIcon />
                  </View>
                )}
                <Body style={{ flex: 1 }}>{i.text}</Body>
              </Row>
              <Row style={{ justifyContent: "space-between", gap: 8 }}>
                <Muted>{clock(i.at)}</Muted>
                <Muted style={{ fontWeight: theme.font.weight.bold, color: theme.color.text }}>{WHO[i.audience]}</Muted>
              </Row>
            </Card>
          </Fragment>
        );
      })}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
