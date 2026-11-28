// One session, at any point of its life: before she books (who's going, why it's in her plan, the Berries to expect,
// what friends will see), once booked (check in, what the companion did about it) and after the check-in (who she
// showed up with, what it paid). Opened from a feed post. Booking here is the same call as Confirm's. Owner: screens.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, clock, longDate, names } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import {
  ActivityArt,
  Avatar,
  AvatarStack,
  Berries,
  Body,
  Button,
  Card,
  KeyValue,
  Label,
  Muted,
  Note,
  NoteText,
  Notice,
  Pill,
  Problem,
  Row,
  Screen,
  Title,
  fieldFor,
  formatMultiplier,
  theme,
} from "../lib/ui.tsx";

export default function Session() {
  const me = useUser();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { data: d, error } = usePoll(() => (me && sessionId ? api().sessionDetail(me.id, sessionId) : Promise.resolve(null)));
  // Her streak with each friend going, and what the companion did about this session: both are hers alone.
  const { data: home } = usePoll(() => (me ? api().memberHome(me.id) : Promise.resolve(null)), 30_000);
  const { data: log } = usePoll(() => (me ? api().actions(me.id) : Promise.resolve(null)), 30_000);
  const [justBooked, setJustBooked] = useState(false); // until the next poll says so too
  const [busy, setBusy] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);

  async function book() {
    if (!me || !sessionId) return;
    setBusy(true);
    try {
      await api().createBooking({ memberId: me.id, sessionId });
      setJustBooked(true);
      setBookError(null);
    } catch (e) {
      setBookError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const c = theme.color;
  const s = d?.session;
  const done = Boolean(d?.checkedInAt);
  const booked = Boolean(d?.booked) || justBooked;
  const friend = d?.together[0] ?? d?.friendsGoing[0];
  const did = log?.items.filter((a) => a.sessionId === sessionId) ?? [];

  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {d && s && (
        <>
          <View style={{ backgroundColor: friend ? fieldFor(friend) : c.surface, borderRadius: theme.radius.card, overflow: "hidden" }}>
            <ActivityArt activity={s.activity} />
            <View style={{ padding: theme.space.card, gap: 4 }}>
              <Title>{d.activity}</Title>
              <Body style={{ fontWeight: theme.font.weight.bold }}>
                {s.date === d.now.slice(0, 10) ? "Today" : longDate(s.date)}, {s.start} · {s.durationMin} min
              </Body>
              <Muted>
                {s.name} · {s.area}
              </Muted>
            </View>
          </View>

          {done ? (
            <Pill tone="good">{`Checked in${d.together.length ? " together" : ""}, ${clock(d.checkedInAt!)}`}</Pill>
          ) : booked ? (
            <Pill tone="good">You&apos;re booked</Pill>
          ) : (
            d.privateReason && <Pill tone="good">{d.privateReason}</Pill>
          )}

          {done && d.together.length > 0 && (
            <Card>
              <Label>You showed up together</Label>
              <Row style={{ gap: 12 }}>
                <AvatarStack names={[me?.name ?? "You", ...d.together]} size={44} />
                <Body style={{ fontWeight: theme.font.weight.bold, flex: 1 }}>You and {names(d.together)}</Body>
              </Row>
            </Card>
          )}

          {!done && (
            <Card>
              <Label>Friends going</Label>
              {d.friendsGoing.length === 0 && <Muted>No friends on this one yet. It still counts.</Muted>}
              {d.friendsGoing.map((n) => {
                const f = home?.friends.find((x) => x.name === n);
                return (
                  <Row key={n} style={{ gap: 12 }}>
                    <Avatar name={n} size={40} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: theme.font.weight.bold }}>{n}</Body>
                      {f && (
                        <Muted>
                          {f.paused ? "Paused, it's safe" : f.streakWeeks === 0 ? "No streak yet" : `Week ${f.streakWeeks} together · ×${formatMultiplier(f.multiplier)}`}
                        </Muted>
                      )}
                    </View>
                  </Row>
                );
              })}
            </Card>
          )}

          {/* Nothing earned (beyond the dose) says nothing, as in the feed. */}
          {(done ? Boolean(d.earned) : !d.blocked) && (
            <Card tone="berries" style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Berries amount={done ? d.earned! : d.expected.amount} plus big />
              <View style={{ flex: 1 }}>
                <Body style={{ color: c.onBerries, fontWeight: theme.font.weight.bold }}>{done ? "Berries earned" : "Berries when you check in"}</Body>
                {!done && <Muted style={{ color: c.onBerries }}>{d.expected.formula}</Muted>}
              </View>
            </Card>
          )}

          {!done && (
            <Card>
              <KeyValue label="Price" value={d.price} />
            </Card>
          )}

          {did.length > 0 && (
            <Card>
              <Label>What your companion did</Label>
              {did.map((a) => (
                <View key={a.id}>
                  <Body>{a.text}</Body>
                  <Muted>
                    {longDate(a.at)}, {clock(a.at)}
                  </Muted>
                </View>
              ))}
              <Button title="What I did for you" variant="text" onPress={() => router.push("/actions")} />
            </Card>
          )}

          {bookError && <Problem>That didn&apos;t go through. Try again in a moment. ({bookError})</Problem>}
          {/* shortcut: a booked session offers Check in whatever the hour, and the server refuses outside its window
              with its own sentence; hide the button outside the window if that reads badly on the phone. */}
          {done ? (
            <Button title="Tell your companion how it went" variant="secondary" onPress={() => router.push("/companion")} />
          ) : booked ? (
            <Button title="Check in" onPress={() => router.push("/check-in")} />
          ) : d.blocked ? (
            <Note>
              <NoteText>{d.blocked}</NoteText>
            </Note>
          ) : (
            <>
              <Note>
                <NoteText>{d.friendsWillSee}</NoteText>
              </Note>
              <Button
                title={busy ? "Booking…" : d.friendsGoing.length ? `Book with ${names(d.friendsGoing)}` : "Book"}
                disabled={busy}
                onPress={book}
              />
            </>
          )}
        </>
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
