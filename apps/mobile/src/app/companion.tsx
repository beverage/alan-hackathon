// The companion's card (companion.md, sections 4, 5 and 9): what it says first, one tap to answer, a 1 to 10 feeling
// when it asks, a few words when it offers (the keyboard's dictation works; hold-to-talk is in record.tsx).
// The toy itself, its dot and its voice line are the screens lane's. Owner: screens.
// The doctor line, the help lines and the limits are fixed sentences: shown as they come, in full, at full size.
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import type { AgentAction, AnswerResult, MomentKind, SayResult } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { COMPANION_LIMITS, NOTICE, clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Mascot, type MascotMood } from "../lib/mascot.tsx";
import { Berries, Body, Button, Card, Input, Label, Muted, Note, NoteText, Notice, Pill, Problem, Row, Screen, theme } from "../lib/ui.tsx";

/** The mascot's look on the card, by the moment it brings (Kyrylo, 28 Nov). Anything else: idle. */
const MOOD: Partial<Record<MomentKind, MascotMood>> = {
  afterwards: "tired",
  dose_reached: "resting",
  welcome_back: "happy",
  slow_start: "sporty",
  friend_going: "sporty",
  week_at_risk: "sporty",
};
const moodFor = (kind: MomentKind | undefined): MascotMood => (kind && MOOD[kind]) || "idle";

const FEELINGS = Array.from({ length: 10 }, (_, i) => i + 1);

export default function Companion() {
  const me = useUser();
  const { data, error } = usePoll(() => (me ? api().moment(me.id) : Promise.resolve(null)));
  const [feeling, setFeeling] = useState<number | null>(null);
  const [words, setWords] = useState("");
  const [result, setResult] = useState<AnswerResult | SayResult | null>(null);
  const [said, setSaid] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const moment = data?.moment ?? null;

  async function answer(choice: string) {
    if (!me || !moment) return;
    setBusy(choice);
    try {
      setResult(await api().answerMoment(me.id, { momentId: moment.id, choice, feeling: feeling ?? undefined, words: words.trim() || undefined }));
      setSendError(null);
    } catch (e) {
      setSendError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function speak() {
    if (!me || !said) return;
    try {
      setResult(await api().say(me.id, { text: said }));
    } catch (e) {
      setSendError((e as Error).message);
    }
  }

  if (result) {
    const doctor = result.level === "see_doctor";
    // A spoken request (SayResult) books nothing here and earns no Berries.
    const booking = "booking" in result ? result.booking : null;
    const berries = "berries" in result ? result.berries : 0;
    return (
      <Screen>
        <Face
          mood={
            result.level === "see_doctor" || result.level === "ease_off"
              ? "calm"
              : moodFor("answer" in result ? result.answer.kind : moment?.kind)
          }
        />
        <Card style={[{ gap: 12 }, doctor && { borderColor: theme.color.lineStrong, borderWidth: 2 }]}>
          <Body style={{ fontSize: theme.font.size.lead, fontWeight: theme.font.weight.bold }}>{result.message}</Body>
          {result.help.map((h) => (
            <Body key={h} style={{ fontSize: theme.font.size.lead, fontWeight: theme.font.weight.bold }}>
              {h}
            </Body>
          ))}
        </Card>
        {booking && !doctor && (
          <Button title="Check in when you're there" onPress={() => router.push({ pathname: "/check-in", params: { sessionId: booking.sessionId } })} />
        )}
        {berries > 0 && (
          <Row style={{ gap: 10 }}>
            <Berries amount={berries} plus />
            <Muted>for answering, whatever the answer</Muted>
          </Row>
        )}
        {result.actions.map((a: AgentAction) => (
          <Card key={a.id} style={{ gap: 8 }}>
            <Body>{a.text}</Body>
            <Pill tone={a.outcome === "done" ? "good" : "neutral"}>{a.outcome}</Pill>
          </Card>
        ))}
        <Button title="Back home" variant={booking && !doctor ? "secondary" : "primary"} onPress={() => router.back()} />
        <Button title="What the companion remembers" variant="text" onPress={() => router.push("/memory")} />
        <Button title="What I did for you" variant="text" onPress={() => router.push("/actions")} />
        <Button title="What I may do for you" variant="text" onPress={() => router.push("/mandate")} />
        <Limits />
        <Notice>{NOTICE}</Notice>
      </Screen>
    );
  }

  const c = theme.color;
  return (
    <Screen>
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}
      <Face mood={moodFor(moment?.kind)} caption={moment ? `${longDate(moment.at)}, ${clock(moment.at)}` : undefined} />

      {data && !moment && <Bubble>Nothing to say right now.</Bubble>}

      {moment && (
        <>
          <Bubble>{moment.text}</Bubble>
          {moment.replaces && (
            <Pill tone="neutral" big>
              <Text
                style={{
                  fontSize: theme.font.size.small,
                  fontWeight: theme.font.weight.bold,
                  color: theme.color.textSecondary,
                  textDecorationLine: "line-through",
                  flexShrink: 1,
                }}
              >
                {`${moment.replaces.activity} · ${longDate(moment.replaces.date)}, ${moment.replaces.start}${
                  moment.replaces.friendName ? ` · with ${moment.replaces.friendName}` : ""
                }`}
              </Text>
            </Pill>
          )}
          {moment.session && (
            <Pill tone="good" big>
              {`${moment.session.activity} · ${moment.session.start}${moment.friendName ? ` · with ${moment.friendName}` : ""}`}
            </Pill>
          )}

          {moment.feeling && (
            <Card style={{ gap: 12 }}>
              <Label>How do you feel, from 1 to 10?</Label>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                {FEELINGS.map((n) => {
                  const on = feeling === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={`${n} of 10`}
                      accessibilityState={{ selected: on }}
                      onPress={() => setFeeling(on ? null : n)}
                      style={({ pressed }) => ({
                        width: 48,
                        height: 48,
                        borderRadius: 12,
                        borderWidth: theme.border.width,
                        borderColor: on ? c.primary : c.line,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: on ? c.primary : c.surface,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <Text style={{ fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: on ? c.onPrimary : c.text }}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Row style={{ justifyContent: "space-between" }}>
                <Muted>Not great</Muted>
                <Muted>Really good</Muted>
              </Row>
            </Card>
          )}

          {moment.words && (
            <Input
              value={words}
              onChangeText={setWords}
              multiline
              maxLength={500}
              placeholder="A few words, if you like"
              style={{ minHeight: 96, textAlignVertical: "top" }}
            />
          )}

          <View style={{ gap: theme.space.gap }}>
            {moment.choices.map((ch, i) => (
              <Button
                key={ch.id}
                title={busy === ch.id ? "…" : ch.label}
                variant={i === 0 ? "primary" : "secondary"}
                disabled={busy !== null}
                onPress={() => void answer(ch.id)}
              />
            ))}
          </View>
          <Note>
            <NoteText>Only you see your answers. Your friends never do.</NoteText>
          </Note>
        </>
      )}

      <Row style={{ gap: theme.space.gap }}>
        <Input value={said} onChangeText={setSaid} maxLength={500} placeholder="Tell the companion something" style={{ flex: 1 }} />
        <Button title="Send" variant="secondary" disabled={!said} onPress={() => void speak()} style={{ paddingHorizontal: 18 }} />
      </Row>
      {sendError && <Problem>That didn&apos;t go through. Try again in a moment. ({sendError})</Problem>}
      <Button title="What the companion remembers" variant="text" onPress={() => router.push("/memory")} />
      <Button title="What I did for you" variant="text" onPress={() => router.push("/actions")} />
      <Button title="What I may do for you" variant="text" onPress={() => router.push("/mandate")} />
      <Limits />
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** The companion's face: the toy, still (no dot, no button). */
function Face({ mood, caption }: { mood: MascotMood; caption?: string }) {
  return (
    <Row style={{ gap: 12 }}>
      <Mascot mood={mood} hasSomething={false} size={136} />
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: theme.font.weight.heavy }}>Your companion</Body>
        {caption && <Muted>{caption}</Muted>}
      </View>
    </Row>
  );
}

/** What the companion says, as a speech bubble. */
function Bubble({ children }: { children: ReactNode }) {
  const c = theme.color;
  return (
    <View
      style={{
        backgroundColor: c.good,
        borderWidth: theme.border.width,
        borderColor: c.goodLine,
        borderRadius: theme.radius.bubble,
        borderTopLeftRadius: theme.radius.bubbleTail,
        padding: 18,
      }}
    >
      <Text style={{ fontSize: theme.font.size.heading, lineHeight: 26, fontWeight: theme.font.weight.semibold, color: c.text }}>{children}</Text>
    </View>
  );
}

/** The companion's limits, in the server's own words, in full. */
const Limits = () => (
  <Note>
    <NoteText>{COMPANION_LIMITS}</NoteText>
  </Note>
);
