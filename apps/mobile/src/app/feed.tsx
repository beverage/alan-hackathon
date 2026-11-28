// Art illustrates the type of session. Attendance, actors and visibility come from the member's feed.
import { useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, View } from "react-native";
import type { FeedItem } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Mascot } from "../lib/mascot.tsx";
import { artFor, legacyPostDetails } from "../lib/social-art.ts";
import { Avatar, AvatarStack, BerryIcon, Body, Card, Muted, Notice, PauseIcon, Problem, Row, theme } from "../lib/ui.tsx";

/** Teal disc for Berries and streak lines that have no friend to show (Kyrylo, 28 Nov). */
function TealDisc({ kind }: { kind: FeedItem["kind"] }) {
  return (
    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: theme.color.good, alignItems: "center", justifyContent: "center" }}>
      {kind === "streak_paused" ? <PauseIcon color={theme.color.onGood} /> : <BerryIcon size={20} />}
    </View>
  );
}
const TEAL = new Set<FeedItem["kind"]>(["berries", "plan_done", "donation", "streak_paused", "streak_resumed"]);

const audience = { member: "Only you", pair: "You two", friends: "Friends", involved: "Those involved", nearby: "Nearby" };
const title: Record<FeedItem["kind"], string> = {
  booked: "Booked a session", checked_in: "Checked in", together: "Checked in together",
  streak_paused: "Streak paused", streak_resumed: "Streak resumed", invitation: "Invitation",
  guest_pass: "Guest pass", newcomer: "New member", companion: "Your companion",
  berries: "Your Berries", plan_done: "Plan completed", donation: "Donation", club_session: "Club announcement",
};

function Post({ item, myName }: { item: FeedItem; myName: string }) {
  const legacy = item.activityId ? {} : legacyPostDetails(item.kind, item.text);
  const art = artFor(item.activityId ?? legacy.activityId);
  const actor = item.actorName ?? legacy.actorName;
  return (
    <Card tone="neutral" style={{ padding: 0, gap: 0, overflow: "hidden" }}>
      {art && (
        <View style={{ width: "100%", aspectRatio: 16 / 9 }}>
          <Image source={art} resizeMode="cover" accessibilityLabel="Simulated group activity illustration"
            style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />
        </View>
      )}
      <Row style={{ padding: 14, gap: 10 }}>
        {item.kind === "companion" && <Mascot hasSomething={false} size={40} />}
        {!actor && TEAL.has(item.kind) && <TealDisc kind={item.kind} />}
        {actor && (item.kind === "together"
          ? <AvatarStack names={[myName, actor]} />
          : <Avatar name={actor} size={38} />)}
        <View style={{ flex: 1 }}>
          <Body style={{ fontWeight: theme.font.weight.bold }}>
            {item.kind === "together" && actor ? `You and ${actor}` : actor ?? item.clubName ?? title[item.kind]}
          </Body>
          <Muted style={{ fontSize: theme.font.size.tiny, color: theme.color.textTertiary }}>{clock(item.at)} · {audience[item.audience]}</Muted>
        </View>
      </Row>
      <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 4 }}>
        <Body>{item.text}</Body>
        {item.clubName && item.actorName && <Muted>{item.clubName}</Muted>}
        {art && <Muted>Activity illustration</Muted>}
      </View>
    </Card>
  );
}

export default function FeedScreen() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().feed(me.id) : Promise.resolve(null)));
  const [groups, setGroups] = useState(false);
  const items = [...(data?.items ?? [])].filter(i => !groups || ["booked", "together", "checked_in", "invitation", "club_session"].includes(i.kind))
    .sort((a, b) => b.at.localeCompare(a.at));
  return <FlatList style={{ backgroundColor: theme.color.bg }} contentContainerStyle={{ padding: theme.space.screen, gap: theme.space.gap }}
    data={items} keyExtractor={i => i.id}
    ListHeaderComponent={<View style={{ gap: 12 }}>
      <Row style={{ gap: 8 }}>{["All updates", "Group activities"].map((label, index) => {
        const selected = groups === (index === 1);
        return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => setGroups(index === 1)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: theme.radius.pill,
            backgroundColor: selected ? theme.color.primary : theme.color.surfaceAlt }}>
          <Body style={{ color: selected ? theme.color.onPrimary : theme.color.text }}>{label}</Body>
        </Pressable>;
      })}</Row>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
    </View>}
    ListEmptyComponent={data ? <Card><Body>{groups ? "No group activity updates yet." : "Nothing here yet."}</Body></Card> : undefined}
    renderItem={({ item, index }) => <View style={{ gap: theme.space.gap }}>
      {items[index - 1]?.at.slice(0, 10) !== item.at.slice(0, 10) && (
        <View style={{ alignSelf: "flex-start", backgroundColor: theme.color.primaryTint, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, marginTop: index ? 8 : 0 }}>
          <Body style={{ color: theme.color.primaryPressed, fontSize: theme.font.size.small, fontWeight: theme.font.weight.heavy }}>
            {longDate(item.at.slice(0, 10))}
          </Body>
        </View>
      )}
      <Post item={item} myName={me?.name ?? "You"} />
    </View>}
    ListFooterComponent={<Notice>{NOTICE}</Notice>} />;
}
