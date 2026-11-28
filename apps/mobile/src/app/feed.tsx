// Art illustrates the type of session. Attendance, actors and visibility come from the member's feed.
import { useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { FeedItem } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Mascot } from "../lib/mascot.tsx";
import { artFor, legacyPostDetails } from "../lib/social-art.ts";
import { Avatar, AvatarStack, BerryIcon, Body, Card, Label, Muted, Notice, PauseIcon, Problem, Row, fieldFor, theme } from "../lib/ui.tsx";

const audience = { member: "Only you", pair: "You two", friends: "Friends", involved: "Those involved", nearby: "Nearby" };
const title: Record<FeedItem["kind"], string> = {
  booked: "Booked a session", checked_in: "Checked in", together: "Checked in together",
  streak_paused: "Streak paused", streak_resumed: "Streak resumed", invitation: "Invitation",
  guest_pass: "Guest pass", newcomer: "New member", companion: "Your companion",
  berries: "Your Berries", plan_done: "Plan completed", donation: "Donation", club_session: "Club announcement",
};

// What friends and clubs do gets a field in that person's colour, with the illustration when there is one.
// Her own lines (Berries, her companion, a paused streak) are quiet rows between them.
function Post({ item, myName }: { item: FeedItem; myName: string }) {
  const c = theme.color;
  const legacy = item.activityId ? {} : legacyPostDetails(item.kind, item.text);
  const art = artFor(item.activityId ?? legacy.activityId);
  const actor = item.actorName ?? legacy.actorName;
  const meta = [item.clubName && item.actorName ? item.clubName : null, clock(item.at), audience[item.audience]].filter(Boolean).join(" · ");
  const words = (
    <View style={{ flex: 1, gap: 2 }}>
      <Body style={actor || art ? { fontWeight: theme.font.weight.bold, fontSize: theme.font.size.lead } : undefined}>{item.text}</Body>
      <Muted>{meta}</Muted>
    </View>
  );
  if (!actor && !art)
    return (
      <Row style={{ gap: 12, paddingHorizontal: 6, alignItems: "flex-start" }}>
        <View style={{ width: 36, alignItems: "center", paddingTop: 2 }}>
          {item.kind === "companion" ? <Mascot hasSomething={false} size={34} /> : item.kind === "streak_paused" ? <PauseIcon /> : <BerryIcon />}
        </View>
        {words}
      </Row>
    );
  return (
    <View style={{ backgroundColor: actor ? fieldFor(actor) : c.surface, borderRadius: theme.radius.card, overflow: "hidden" }}>
      {art && (
        <View style={{ width: "100%", aspectRatio: 16 / 9 }}>
          <Image source={art} resizeMode="cover" accessibilityLabel="Simulated group activity illustration"
            style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />
          <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: c.surface, borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.tiny, fontWeight: theme.font.weight.bold, color: c.text }}>Illustration</Text>
          </View>
        </View>
      )}
      <Row style={{ padding: 14, gap: 12, alignItems: "flex-start" }}>
        {actor && (item.kind === "together" ? <AvatarStack names={[myName, actor]} size={40} /> : <Avatar name={actor} size={44} ring />)}
        {words}
      </Row>
    </View>
  );
}

export default function FeedScreen() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().feed(me.id) : Promise.resolve(null)));
  const [groups, setGroups] = useState(false);
  const items = [...(data?.items ?? [])].filter(i => !groups || ["booked", "together", "checked_in", "invitation", "club_session"].includes(i.kind))
    .sort((a, b) => b.at.localeCompare(a.at));
  return <FlatList style={{ backgroundColor: theme.color.bg }} contentContainerStyle={{ padding: theme.space.screen, gap: theme.space.card }}
    data={items} keyExtractor={i => i.id}
    ListHeaderComponent={<View style={{ gap: 12 }}>
      <Row style={{ gap: 8 }}>{["All updates", "Group activities"].map((label, index) => {
        const selected = groups === (index === 1);
        return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => setGroups(index === 1)} style={{ paddingHorizontal: 16, paddingVertical: 11, borderRadius: theme.radius.pill,
            backgroundColor: selected ? theme.color.text : theme.color.surface }}>
          <Body style={{ fontWeight: theme.font.weight.bold, color: selected ? theme.color.surface : theme.color.text }}>{label}</Body>
        </Pressable>;
      })}</Row>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
    </View>}
    ListEmptyComponent={data ? <Card><Body>{groups ? "No group activity updates yet." : "Nothing here yet."}</Body></Card> : undefined}
    renderItem={({ item, index }) => <View style={{ gap: theme.space.gap }}>
      {items[index - 1]?.at.slice(0, 10) !== item.at.slice(0, 10) && <Label>{longDate(item.at.slice(0, 10))}</Label>}
      <Post item={item} myName={me?.name ?? "You"} />
    </View>}
    ListFooterComponent={<Notice>{NOTICE}</Notice>} />;
}
