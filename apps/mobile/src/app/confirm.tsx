// Confirmation (spec 3): book a session, then see friends, expected Berries, price and what friends see. Shell — owner: screens.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import type { BookingCreated } from "@base/shared";
import { api } from "../lib/api.ts";
import { last } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Confirm() {
  const me = useUser();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [booked, setBooked] = useState<BookingCreated | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function book() {
    if (!me || !sessionId) return;
    try {
      const result = await api().createBooking({ memberId: me.id, sessionId });
      last.booking = result;
      setBooked(result);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen>
      <Muted>{sessionId}</Muted>
      {!booked && <Button title="Book" disabled={!me || !sessionId} onPress={book} />}
      {error && <Muted>{error}</Muted>}
      {booked && (
        <Card>
          <Text style={{ fontSize: 18, fontWeight: "700" }}>Booked</Text>
          {booked.friendsGoing.length > 0 && <Text>With {booked.friendsGoing.join(", ")}</Text>}
          <Text>
            {booked.expected.amount} Berries ({booked.expected.formula})
          </Text>
          <Text>{booked.price}</Text>
          <Muted>{booked.friendsWillSee}</Muted>
          <Button title="Check in" onPress={() => router.push({ pathname: "/check-in", params: { sessionId } })} />
        </Card>
      )}
    </Screen>
  );
}
