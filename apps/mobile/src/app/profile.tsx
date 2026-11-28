// Profile (spec 3, mandatory): Berries, sessions this month, friends, the member's code, sharing, nudges to friends
// and incognito (companion.md, section 3), and pausing this week (spec 4). Owner: screens.
// No "Best streak": each pair shows its own streak and nothing ranks friends (tone check). The code shows as a QR a
// friend scans, and as six digits a friend types under "Add a friend" (spec 3, check 7).
import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { ApiCallError, type PauseReason, type UpdateSharing } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { SCHEME, addFriendByCode } from "../lib/friends.ts";
import { NOTICE, PAUSE_REASONS, friendLink } from "../lib/move-together.ts";
import { WeeklyMovement } from "../lib/weekly-movement.tsx";
import { Qr } from "../lib/qr.tsx";
import { useUser } from "../lib/session.ts";
import {
  Avatar,
  Body,
  Button,
  Card,
  ChoiceRow,
  Divider,
  Heading,
  Input,
  Label,
  Multiplier,
  Muted,
  Notice,
  PauseIcon,
  Pill,
  Problem,
  Row,
  Screen,
  Section,
  Title,
  Toggle,
  theme,
} from "../lib/ui.tsx";

type Setting = keyof UpdateSharing;

export default function Profile() {
  const me = useUser();
  const { data: p, error } = usePoll(() => (me ? api().profile(me.id) : Promise.resolve(null)));
  // A switch moves at once; the poll catches up. A failed save puts it back.
  const [pending, setPending] = useState<Partial<Record<Setting, boolean>>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    if (!p) return;
    setPending((prev) => {
      const left = Object.fromEntries(Object.entries(prev).filter(([k, v]) => p.member[k as Setting] !== v));
      return Object.keys(left).length === Object.keys(prev).length ? prev : left;
    });
  }, [p]);

  const value = (k: Setting) => pending[k] ?? p?.member[k] ?? false;

  async function change(k: Setting, next: boolean) {
    if (!p) return;
    setPending((prev) => ({ ...prev, [k]: next }));
    setSaveError(null);
    try {
      await api().updateSharing(p.member.id, { [k]: next });
    } catch (e) {
      setPending((prev) => {
        const rest = { ...prev };
        delete rest[k];
        return rest;
      });
      setSaveError((e as Error).message);
    }
  }

  const c = theme.color;
  const incognito = value("incognito");

  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      {me && !p && <WeeklyMovement />}
      {p && (
        <>
          <View style={{ alignItems: "center", gap: 10 }}>
            <Avatar name={p.member.name} size={88} />
            <Title>{p.member.name}</Title>
            {incognito && (
              <View style={{ backgroundColor: c.neutral, borderRadius: theme.radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ fontFamily: theme.font.family, color: c.textSecondary, fontSize: theme.font.size.meta, fontWeight: theme.font.weight.bold }}>Incognito</Text>
              </View>
            )}
          </View>

          <Row style={{ gap: theme.space.gap, alignItems: "stretch" }}>
            <Stat value={String(p.berries)} label="Berries" />
            <Stat value={String(p.sessionsThisMonth)} label="Sessions this month" />
          </Row>

          {p.member.id === me?.id && <>
            <WeeklyMovement />
            <WalkingPreview key={me.id} memberId={me.id} />
          </>}

          <Card tone="primary" style={{ borderRadius: theme.radius.card, gap: 6 }}>
            <Label onPrimary>My code</Label>
            <Text selectable style={{ color: c.onPrimary, fontSize: theme.font.size.display, fontWeight: theme.font.weight.heavy, letterSpacing: 6 }}>
              {`${p.code.slice(0, 3)} ${p.code.slice(3)}`}
            </Text>
            <Muted onPrimary>A friend scans it, or types the six digits.</Muted>
            <View style={{ alignSelf: "center", marginTop: 8, padding: 10, backgroundColor: "#fff", borderRadius: theme.radius.card }}>
              <Qr value={friendLink(SCHEME, p.code)} size={200} label={`QR code for your code ${p.code}`} />
            </View>
          </Card>

          {me && <AddFriend memberId={me.id} />}

          <Section title="What friends see">
            <Card style={{ gap: 14 }}>
              <SwitchRow
                title="Share my sessions with friends"
                caption={
                  value("sharing")
                    ? "Friends see which sessions you are going to. Never your plan or how you feel."
                    : "Friends see nothing. Your sessions and Berries still count."
                }
                value={value("sharing")}
                onChange={(v) => void change("sharing", v)}
              />
              <Divider />
              <SwitchRow
                title="Friends may nudge me"
                caption={
                  value("nudgeFriends")
                    ? "A friend may be asked to invite you along. They never hear why."
                    : "Only you hear from the companion. Friends are never asked to invite you."
                }
                value={value("nudgeFriends")}
                onChange={(v) => void change("nudgeFriends", v)}
              />
              <Divider />
              <SwitchRow
                title="Incognito"
                caption={
                  incognito
                    ? "Friends see nothing of yours, and the companion stays quiet until you open it. Your sessions still earn Berries."
                    : "Take a quiet break whenever you like."
                }
                value={incognito}
                onChange={(v) => void change("incognito", v)}
              />
              {saveError && <Muted>That didn&apos;t save. Try again in a moment. ({saveError})</Muted>}
            </Card>
          </Section>

          {me && <PauseWeek memberId={me.id} />}

          {p.friends.length > 0 && (
            <Section title="Friends">
              <Card style={{ gap: 14 }}>
                {p.friends.map((f) => (
                  <Row key={f.id} style={{ gap: 12 }}>
                    <Avatar name={f.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: theme.font.weight.bold }}>{f.name}</Body>
                      <Row style={{ gap: 6 }}>
                        <Muted>{f.sessionsTogether === 1 ? "1 session together" : `${f.sessionsTogether} sessions together`}</Muted>
                        {f.paused && (
                          <>
                            <PauseIcon />
                            <Muted>paused</Muted>
                          </>
                        )}
                      </Row>
                    </View>
                    <Multiplier value={f.multiplier} paused={f.paused} />
                  </Row>
                ))}
              </Card>
            </Section>
          )}
        </>
      )}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

// A friend's code is 6 digits; the server finds who it belongs to and adds the pair for both.
function AddFriend({ memberId }: { memberId: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const digits = code.replace(/\D/g, "");

  async function add() {
    setBusy(true);
    setSaid(null);
    const r = await addFriendByCode(memberId, digits);
    setSaid(r.said);
    if (r.ok) setCode("");
    setBusy(false);
  }

  return (
    <Section title="Add a friend">
      <Card style={{ gap: 12 }}>
        <Button title="Scan a friend's code" onPress={() => router.push("/scan")} />
        <Muted>Or ask your friend for the code on their profile and type it here.</Muted>
        <Input
          value={code}
          onChangeText={setCode}
          placeholder="6 digits"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel="Your friend's code"
        />
        <Button title={busy ? "Adding…" : "Add friend"} disabled={busy || digits.length !== 6} onPress={() => void add()} />
        {said && <Muted>{said}</Muted>}
      </Card>
    </Section>
  );
}

// Pauses the week holding the demo clock's today; the server stores its Monday. Asks once first: there is no undo yet.
function PauseWeek({ memberId }: { memberId: string }) {
  // The week on the demo clock, from the server, so a reload still shows the pause and her reason.
  const { data: wk } = usePoll(() => api().weekPause(memberId));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  // What she just did, shown at once; the poll says the same within 2 seconds.
  const [justPaused, setJustPaused] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ week: string; reason: PauseReason | null } | null>(null);

  const paused = !!wk && (wk.paused || justPaused === wk.week);
  const reason = wk && picked?.week === wk.week ? picked.reason : (wk?.reason ?? null);

  async function pause() {
    setAsking(false);
    setBusy(true);
    setSaid(null);
    try {
      const { now } = await api().demoClock();
      const p = await api().createPause({ memberId, week: now.slice(0, 10) });
      setJustPaused(p.week);
    } catch (e) {
      // 409 carries the server's fixed sentence (the week is already over).
      const status = e instanceof ApiCallError ? e.status : 0;
      setSaid(status === 409 ? (e as Error).message : `That didn't go through. Try again in a moment. (${(e as Error).message})`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Pause this week">
      <Card style={{ gap: 12 }}>
        <Muted>Nothing is lost: your streaks wait for you. Friends see &quot;paused&quot;, never why.</Muted>
        {paused && wk ? (
          <>
            <Row style={{ gap: 8 }}>
              <PauseIcon />
              <Body style={{ fontWeight: theme.font.weight.bold }}>This week is paused. Nothing is lost.</Body>
            </Row>
            <PauseReasonPicker
              memberId={memberId}
              week={wk.week}
              reason={reason}
              justPicked={picked?.week === wk.week}
              onKept={(r) => setPicked({ week: wk.week, reason: r })}
            />
          </>
        ) : asking ? (
          <>
            <Body>Pause the rest of this week?</Body>
            <ChoiceRow yes="Pause it" onYes={() => void pause()} no="Keep going" onNo={() => setAsking(false)} />
          </>
        ) : (
          <Button title={busy ? "Pausing…" : "Pause this week"} variant="secondary" disabled={busy || !wk} onPress={() => setAsking(true)} />
        )}
        {said && <Muted>{said}</Muted>}
      </Card>
    </Section>
  );
}

/** Once the week is paused: why, if she wants to say. "No reason" is first and is the default. */
function PauseReasonPicker({ memberId, week, reason, justPicked, onKept }: {
  memberId: string; week: string; reason: PauseReason | null; justPicked: boolean; onKept: (r: PauseReason | null) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);

  async function pick(r: PauseReason | null) {
    setProblem(null);
    try {
      await api().setPauseReason(memberId, { week, reason: r });
      onKept(r);
    } catch (e) {
      setProblem(`That didn't go through. Try again in a moment. (${(e as Error).message})`);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Body>Want to say why? You don&apos;t have to.</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PAUSE_REASONS.map(([r, label]) => (
          <Pressable
            key={label}
            onPress={() => void pick(r)}
            accessibilityRole="button"
            accessibilityState={{ selected: reason === r }}
            hitSlop={4}
          >
            <Pill big tone={reason === r ? "primary" : "neutral"}>{label}</Pill>
          </Pressable>
        ))}
      </View>
      {justPicked && <Muted>{reason === null ? "No reason. Nobody has to explain a paused week." : "Kept. Friends never see it."}</Muted>}
      {problem && <Muted>{problem}</Muted>}
    </View>
  );
}

function SwitchRow({ title, caption, value, onChange }: { title: string; caption: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Body style={{ fontWeight: theme.font.weight.bold }}>{title}</Body>
        <Muted>{caption}</Muted>
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={title} />
    </Row>
  );
}

function WalkingPreview({ memberId }: { memberId: string }) {
  const [minutes, setMinutes] = useState("20");
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  async function preview(text: string) {
    setLoading(true);
    setReply("");
    try {
      const result = await api().say(memberId, { text });
      setReply([result.message, ...result.help].join("\n"));
    } catch {
      setReply("The preview couldn’t load. Try again.");
    } finally {
      setLoading(false);
    }
  }
  return <Section title="My digital twin">
    <Card style={{ gap: 12 }}>
      <Body>What if I added a walk on Monday, Wednesday and Friday at 12:30 next week?</Body>
      <Label>Minutes per walk</Label>
      <Input accessibilityLabel="Minutes per walk" keyboardType="number-pad" value={minutes} maxLength={3} editable={!loading}
        onChangeText={value => { setMinutes(value); setReply(""); }} />
      <Button title={loading ? "Loading…" : "Preview my week"} variant="secondary"
        disabled={loading || !/^\d+$/.test(minutes) || Number(minutes) < 1 || Number(minutes) > 120}
        onPress={() => void preview(`What if I add three ${minutes}-minute walks next week?`)} />
      <Button title="View demo lab history" variant="text" disabled={loading}
        onPress={() => void preview("Show my demo lab history")} />
      {!!reply && <Body>{reply}</Body>}
    </Card>
  </Section>;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <Heading style={{ fontSize: theme.font.size.big }}>{value}</Heading>
      <Muted>{label}</Muted>
    </Card>
  );
}
