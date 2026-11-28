// Profile (spec 3, mandatory): Berries, sessions this month, best streak, friends, the member's code, sharing,
// nudges to friends and incognito (companion.md, section 3).
// Shell — owner: screens. "Show my code" as a QR and "Scan a friend" are the screens lane's (no new native module).
import { Text } from "react-native";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { useUser } from "../lib/session.ts";
import { Button, Card, Muted, Screen } from "../lib/ui.tsx";

export default function Profile() {
  const me = useUser();
  const { data: p, error } = usePoll(() => (me ? api().profile(me.id) : Promise.resolve(null)));
  return (
    <Screen>
      {error && <Muted>{error.message}</Muted>}
      {p && (
        <>
          <Card>
            <Text style={{ fontSize: 18, fontWeight: "700" }}>{p.member.name}</Text>
            <Text>{p.berries} Berries</Text>
            <Muted>
              {p.sessionsThisMonth} sessions this month · best streak {p.bestStreak} weeks
            </Muted>
            <Muted>My code: {p.code}</Muted>
          </Card>
          {p.friends.map((f) => (
            <Card key={f.id}>
              <Text>{f.name}</Text>
              <Muted>
                {f.sessionsTogether} sessions together · {f.paused ? "Streak paused" : `×${f.multiplier}`}
              </Muted>
            </Card>
          ))}
          <Button
            title={p.member.sharing ? "Sharing is on" : "Sharing is off"}
            onPress={() => void api().updateSharing(p.member.id, { sharing: !p.member.sharing })}
          />
          <Button
            title={p.member.nudgeFriends ? "Friends may nudge me: on" : "Friends may nudge me: off"}
            onPress={() => void api().updateSharing(p.member.id, { nudgeFriends: !p.member.nudgeFriends })}
          />
          <Button
            title={p.member.incognito ? "Incognito is on" : "Incognito is off"}
            onPress={() => void api().updateSharing(p.member.id, { incognito: !p.member.incognito })}
          />
        </>
      )}
    </Screen>
  );
}
