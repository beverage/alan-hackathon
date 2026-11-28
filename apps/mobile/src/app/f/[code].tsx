// A friend's QR opened the app: the iPhone camera read the link on their Check in screen or Profile. The same exchange
// as the in-app scanner: both are checked in when a session you both booked is open now, and otherwise you become friends.
import { useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { meetFriend } from "../../lib/friends.ts";
import { NOTICE } from "../../lib/move-together.ts";
import { useUser } from "../../lib/session.ts";
import { Button, Card, Muted, Notice, Screen } from "../../lib/ui.tsx";

export default function FriendLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const me = useUser();
  const [said, setSaid] = useState<string | null>(null);
  const sent = useRef(false); // one exchange per link, however often this screen renders

  useEffect(() => {
    if (sent.current) return;
    if (!me) return setSaid("Choose who this phone is first, then scan again.");
    if (!/^\d{6}$/.test(code ?? "")) return setSaid("That isn't a friend's code.");
    sent.current = true;
    void meetFriend(me.id, code).then((s) => (s === null ? router.replace("/together") : setSaid(s)));
  }, [me, code]);

  return (
    <Screen>
      <Card>
        <Muted>{said ?? "Checking you in together…"}</Muted>
      </Card>
      <Button title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace(me ? "/home" : "/"))} />
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
