// Confirmation (spec 3): book a session, then see friends, expected Berries, price and what friends see. Owner: screens.
// The ticket's name and time come from the day's session list (the same route Sessions reads); the shapes are unchanged.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import type { BookingCreated } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { NOTICE, last, names, price } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import {
  Avatar,
  Berries,
  Body,
  Button,
  Card,
  Divider,
  Heading,
  KeyValue,
  Label,
  Muted,
  Note,
  NoteText,
  Notice,
  Problem,
  Row,
  Screen,
  Title,
  theme,
} from "../lib/ui.tsx";

export default function Confirm() {
  const me = useUser();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [booked, setBooked] = useState<BookingCreated | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: list } = usePoll(() => (me ? api().sessions(me.id) : Promise.resolve(null)), 30_000);
  const choice = list?.items.find((i) => i.session.id === sessionId);
  const s = choice?.session;

  async function book() {
    if (!me || !sessionId) return;
    setBusy(true);
    try {
      const result = await api().createBooking({ memberId: me.id, sessionId });
      last.booking = result;
      setBooked(result);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const friends = booked ? booked.friendsGoing : (choice?.friendNames ?? []);

  return (
    <Screen>
      <Card style={{ padding: 0, gap: 0 }}>
        <View
          style={{
            backgroundColor: theme.color.primaryTint,
            borderTopLeftRadius: theme.radius.card,
            borderTopRightRadius: theme.radius.card,
            padding: 18,
            gap: 4,
          }}
        >
          <Title>{s ? `${s.date === list?.date ? "Today" : s.date}, ${s.start}` : "Your session"}</Title>
          {s && (
            <Muted>
              {s.name} · {s.area} · {s.durationMin} min
            </Muted>
          )}
        </View>
        <Divider dashed />
        <View style={{ padding: 18, gap: 12 }}>
          {friends.length > 0 ? (
            <>
              <Label>Friends going</Label>
              {friends.map((n) => (
                <Row key={n} style={{ gap: 12 }}>
                  <Avatar name={n} size={40} />
                  <Body style={{ fontWeight: theme.font.weight.bold }}>{n}</Body>
                </Row>
              ))}
            </>
          ) : (
            <Muted>No friends on this one yet. It still counts.</Muted>
          )}
        </View>
      </Card>

      {!booked && (
        <>
          {s && <KeyValue label="Price" value={s.priceEur === 0 ? "Free" : `${price(s.priceEur)}, paid at the club`} />}
          <Button
            title={busy ? "Booking…" : friends.length ? `Book with ${names(friends)}` : "Book"}
            disabled={!me || !sessionId || busy}
            onPress={book}
          />
        </>
      )}

      {error && <Problem>That didn&apos;t go through. Try again in a moment. ({error})</Problem>}

      {booked && (
        <>
          <Heading>You&apos;re booked</Heading>
          <Card tone="berries" style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Berries amount={booked.expected.amount} plus big />
            <View style={{ flex: 1 }}>
              <Body style={{ color: theme.color.onBerries, fontWeight: theme.font.weight.bold }}>Berries when you check in</Body>
              <Muted style={{ color: theme.color.onBerries }}>{booked.expected.formula}</Muted>
            </View>
          </Card>
          <Card>
            <KeyValue label="Price" value={booked.price} />
          </Card>
          <Note>
            <NoteText>{booked.friendsWillSee}</NoteText>
          </Note>
          <Button title="Check in" onPress={() => router.push({ pathname: "/check-in", params: { sessionId } })} />
        </>
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
