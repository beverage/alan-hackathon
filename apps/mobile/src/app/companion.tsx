// The companion as a chat (companion.md, sections 4, 5 and 9): what it says on the left, what she answers on the right,
// and one message box at the foot of the page. A card that asks gets one tap to answer and a 1 to 10 feeling when it
// asks; when it offers words, what is in the message box goes with her answer (the keyboard's dictation works;
// hold-to-talk is in record.tsx). The screen shows this visit; the member’s conversation history is kept on the server for follow-ups.
// The toy itself, its dot and its voice line are the screens lane's. Owner: screens.
// The doctor line, the help lines and the limits are fixed sentences: shown as they come, in full, at full size.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AnswerResult, SayResult } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { api } from "../lib/api.ts";
import { clock, longDate } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Waveform } from "../lib/voice-waveform.tsx";
import { LiveVoice } from "../lib/live-voice.tsx";
import { spokenChoice } from "../lib/voice-turn.ts";
import { Mascot, type MascotMood } from "../lib/mascot.tsx";
import { companionMood } from "../lib/mascot-mood.ts";
import { Berries, Body, Button, Card, Input, Label, Muted, Pill, Problem, Row, Screen, fieldFor, theme } from "../lib/ui.tsx";

const FEELINGS = Array.from({ length: 10 }, (_, i) => i + 1);
/** The message bar's two buttons: the input's corners, so the three read as one row. */
const bar = { paddingHorizontal: 18, borderRadius: theme.radius.input, borderWidth: 0, backgroundColor: theme.color.surface };

/** One line of the thread: something said (hers on the right), or the companion's reply with what it did. */
type Line = { text: string; mine?: boolean } | { reply: AnswerResult | SayResult };

export default function Companion() {
  return Platform.OS === "android" ? <AndroidChatSheet /> : <CompanionChat />;
}

function AndroidChatSheet() {
  const [expanded, setExpanded] = useState(true);
  const { top } = useSafeAreaInsets();
  useEffect(() => {
    const keyboard = Keyboard.addListener("keyboardDidShow", () => setExpanded(true));
    return () => keyboard.remove();
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.32)" }}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => router.back()} />
      <View accessibilityViewIsModal style={{
        height: expanded ? "100%" : "55%", paddingTop: expanded ? top : 0,
        backgroundColor: theme.color.bg, borderTopLeftRadius: expanded ? 0 : 24,
        borderTopRightRadius: expanded ? 0 : 24, overflow: "hidden",
      }}>
        <Row style={{ paddingHorizontal: 16, justifyContent: "space-between" }}>
          <Body style={{ fontWeight: theme.font.weight.heavy }}>Mo</Body>
          <Row>
            <Pressable accessibilityRole="button" onPress={() => setExpanded(value => !value)} style={{ padding: 12 }}>
              <Body>{expanded ? "Collapse" : "Expand"}</Body>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ padding: 12 }}>
              <Body>Close</Body>
            </Pressable>
          </Row>
        </Row>
        <CompanionChat />
      </View>
    </View>
  );
}

export function CompanionChat({ visible = true }: { visible?: boolean } = {}) {
  const me = useUser();
  return <Chat key={me?.id ?? "picker"} visible={visible} me={me} />;
}

function Chat({ visible, me }: { visible: boolean; me: ReturnType<typeof useUser> }) {
  const [voice, setVoice] = useState(false);
  useFocusEffect(useCallback(() => () => setVoice(false), []));
  useEffect(() => { if (!visible) setVoice(false); }, [visible]);
  const { data, error } = usePoll(() => (me ? api().moment(me.id) : Promise.resolve(null)));
  const [thread, setThread] = useState<Line[]>([]);
  // The poll can still hold a card for a moment after she answered it.
  const [answered, setAnswered] = useState<string[]>([]);
  const [feeling, setFeeling] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const moment = data?.moment && !answered.includes(data.moment.id) ? data.moment : null;
  // Once the poll has moved on, forget what was answered: after a demo reset the same card comes again and must show.
  const polled = data ? data.moment?.id ?? "" : null;
  useEffect(() => { if (polled !== null) setAnswered(ids => (ids.length && !ids.includes(polled) ? [] : ids)); }, [polled]);
  const add = (...lines: Line[]) => setThread((t) => [...t, ...lines]);
  // The mascot's look: by the moment, and calm when the latest reply carries the doctor line or says to ease off.
  const lastReply = [...thread].reverse().find((l): l is { reply: AnswerResult | SayResult } => "reply" in l)?.reply;

  async function answer(choice: { id: string; label: string }, said = draft) {
    if (!me || !moment) return false;
    setVoice(false); // a tap answers the card and ends voice
    const words = moment.words ? said.trim() : "";
    setBusy(choice.id);
    try {
      const reply = await api().answerMoment(me.id, { momentId: moment.id, choice: choice.id, feeling: feeling ?? undefined, words: words || undefined });
      // An answered card leaves the poll: the thread keeps the exchange.
      add({ text: moment.text }, { mine: true, text: [choice.label, feeling && `${feeling} of 10`, words].filter(Boolean).join("\n") }, { reply });
      setAnswered((ids) => [...ids, moment.id]);
      setFeeling(null);
      if (words) setDraft("");
      setSendError(null);
      return true;
    } catch (e) {
      setSendError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  // The choice her words answer the open card with. A choice she names outright is taken at once; otherwise the server
  // reads what she meant (one model call, checked in plain code). On a card that takes words her words are always kept:
  // if neither finds a choice, under the neutral one ("It was fine"), else the first. A server without the route, or
  // one that fails, counts as no choice found.
  async function choiceFor(text: string) {
    if (!me || !moment) return null;
    const { choices, words } = moment;
    const named = spokenChoice(text, choices);
    if (named) return named;
    const read = await api().pickChoice(me.id, { text, choices: choices.map(({ id, label }) => ({ id, label })) }).catch(() => null);
    return choices.find(c => c.id === read?.choice) ?? spokenChoice(text, choices, words)
      ?? (words ? choices.find(c => c.id === "fine") ?? choices[0] ?? null : null);
  }

  // A card is open and she answers by voice: what she said goes into the message box and voice closes. Once it has
  // closed, the words are sent exactly as if she had typed them and pressed Send (one path for voice and typing).
  const [spoken, setSpoken] = useState<string | null>(null);
  function wordsForCard(text: string): boolean {
    if (!moment) return false;
    setDraft(text);
    setSpoken(text);
    return true;
  }
  useEffect(() => {
    if (spoken === null || voice) return;
    setSpoken(null);
    void speak(spoken);
  }, [spoken, voice]); // eslint-disable-line react-hooks/exhaustive-deps

  // From the keyboard's send key, `typed` is what the field holds: the state can be a keystroke behind.
  async function speak(typed = draft) {
    const text = typed.trim();
    if (!me || !text || busy) return;
    // A card is open: her words answer it when they mean one of its choices (and always on a card that takes words, so
    // "back stiff" is kept and the gentler session follows). They stay in the box until the answer has gone through.
    if (moment) {
      setBusy("say");
      const choice = await choiceFor(text);
      setBusy(null);
      if (choice) {
        if (await answer(choice, text)) setDraft("");
        return;
      }
    }
    setDraft("");
    add({ mine: true, text });
    setBusy("say");
    try {
      add({ reply: await api().say(me.id, { text }) });
      setSendError(null);
    } catch (e) {
      setSendError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const c = theme.color;
  return (
    <Screen
      follow
      header={<Face mood={companionMood(moment?.kind, lastReply?.level ?? data?.level)} caption={moment ? `${longDate(moment.at)}, ${clock(moment.at)}` : undefined} />}
      footer={
        <>
          {voice && me ? <LiveVoice memberId={me.id} capture={wordsForCard} onUnsent={setDraft} onWords={text => add({ mine: true, text })} onReply={reply => add({ reply })} onClose={() => setVoice(false)} /> : <Row style={{ gap: 8 }}>
            <Input
              value={draft}
              onChangeText={setDraft}
              maxLength={500}
              placeholder={moment?.words ? "Add a few words" : "Write a message"}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={(e) => void speak(e.nativeEvent.text)}
              style={{ flex: 1, borderWidth: 0 }}
            />
            {draft.trim() ? <Button title="Send" variant="secondary" disabled={!draft.trim() || busy !== null} onPress={() => void speak()} style={bar} /> :
              <Button accessibilityLabel="Start voice chat with Mo" accessibilityHint="Opens the microphone for a spoken conversation" disabled={!me || !!busy} onPress={() => {
                Keyboard.dismiss();
                setSendError(null);
                setVoice(true);
              }} style={[bar, { backgroundColor: theme.color.action, minWidth: 52, minHeight: 48 }]}><Waveform /></Button>}
          </Row>}
        </>
      }
    >
      {error && <Problem>Can&apos;t reach the server just now. Trying again… ({error.message})</Problem>}

      {data && !moment && thread.length === 0 && <Bubble>Hi{me?.name ? ` ${me.name.split(" ")[0]}` : ""}, I’m Mo, your Alan companion. What’s on your mind today?</Bubble>}

      {thread.map((line, i) => ("reply" in line ? <Reply key={i} reply={line.reply} /> : <Bubble key={i} mine={line.mine ? fieldFor(me?.name ?? "") : undefined}>{line.text}</Bubble>))}
      {busy === "say" && <Bubble>Mo is replying…</Bubble>}
      {/* The open card comes after the chat, so its choices sit at the bottom, next to the message box and voice. */}
      {moment && (
        <>
          <Bubble>{moment.text}</Bubble>
          {moment.replaces && (
            <Pill tone="neutral" big>
              <Text
                style={{
                  fontFamily: theme.font.family,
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
            <Pill tone="surface" big style={moment.friendName ? { backgroundColor: fieldFor(moment.friendName) } : undefined}>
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
                        borderRadius: 24,
                        borderWidth: theme.border.width,
                        borderColor: on ? c.text : c.line,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: on ? c.text : c.surface,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: on ? c.onPrimary : c.text }}>{n}</Text>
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

          <View style={{ gap: theme.space.gap }}>
            {moment.choices.map((ch, i) => (
              <Button
                key={ch.id}
                title={busy === ch.id ? "Sending…" : ch.label}
                variant={i === 0 ? "primary" : "secondary"}
                disabled={busy !== null}
                onPress={() => void answer(ch)}
              />
            ))}
          </View>
          <Muted style={{ paddingHorizontal: 6 }}>Only you see your answers. Your friends never do.</Muted>
        </>
      )}
      {sendError && <Problem>That didn&apos;t go through. Try again in a moment. ({sendError})</Problem>}
    </Screen>
  );
}

/** The companion's reply: its sentences in full, then what it did. A spoken request (SayResult) books nothing here and
 *  earns no Berries. */
function Reply({ reply }: { reply: AnswerResult | SayResult }) {
  const booking = "booking" in reply && reply.level !== "see_doctor" ? reply.booking : null;
  const berries = "berries" in reply ? reply.berries : 0;
  return (
    <>
      <Bubble>{reply.message}</Bubble>
      {reply.help.map((h) => (
        <Bubble key={h}>{h}</Bubble>
      ))}
      {booking && (
        <Button
          title="Check in when you're there"
          onPress={() => {
            // The companion is a sheet: put it away first, so check-in opens on Home's stack and not inside the sheet.
            if (router.canDismiss()) router.back();
            router.push({ pathname: "/check-in", params: { sessionId: booking.sessionId } });
          }}
        />
      )}
      {berries > 0 && (
        <Row style={{ gap: 10 }}>
          <Berries amount={berries} plus />
          <Muted>for answering, whatever the answer</Muted>
        </Row>
      )}
      {reply.actions.map((a) => (
        <Card key={a.id} style={{ gap: 8 }}>
          <Body>{a.text}</Body>
          <Pill tone={a.outcome === "done" ? "good" : "neutral"}>{a.outcome}</Pill>
        </Card>
      ))}
    </>
  );
}

/** The companion's face: the toy, still (no dot, no button). */
function Face({ mood, caption }: { mood: MascotMood; caption?: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={{ gap: 6, paddingHorizontal: theme.space.screen, paddingVertical: 6 }}>
      <Row style={{ gap: 12 }}>
        <Mascot mood={mood} hasSomething={false} size={64} />
        <View style={{ flex: 1 }}>
          <Body style={{ fontWeight: theme.font.weight.heavy }}>Mo</Body>
          {caption && <Muted>{caption}</Muted>}
        </View>
        <Button variant="text" accessibilityLabel="Mo settings" accessibilityState={{ expanded }}
          accessibilityHint="Shows or hides Memory, Actions and Permissions"
          style={{ width: 48, height: 48, paddingHorizontal: 0, paddingVertical: 0 }}
          onPress={() => setExpanded(value => !value)}>
          <Text accessible={false} style={{ color: theme.color.text, fontSize: 26 }}>⚙︎</Text>
        </Button>
      </Row>
      {expanded && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {MENU.map(([title, href]) => <Button key={href} title={title} variant="secondary" onPress={() => {
          setExpanded(false);
          router.push(href);
        }} />)}
      </View>}
    </View>
  );
}

/** A speech bubble: the companion's on the left in white, hers on the right in her own field colour (`mine`). */
function Bubble({ children, mine }: { children: ReactNode; mine?: string }) {
  const c = theme.color;
  return (
    <View
      style={[
        { maxWidth: "88%", borderRadius: theme.radius.bubble, padding: 18 },
        mine
          ? { alignSelf: "flex-end", backgroundColor: mine, borderBottomRightRadius: theme.radius.bubbleTail }
          : { alignSelf: "flex-start", backgroundColor: c.surface, borderTopLeftRadius: theme.radius.bubbleTail },
      ]}
    >
      <Text style={{ fontFamily: theme.font.family, fontSize: theme.font.size.heading, lineHeight: 26, fontWeight: theme.font.weight.semibold, color: c.text }}>
        {children}
      </Text>
    </View>
  );
}

/** Mo settings opens the member’s memory, action history and permissions. */
const MENU = [
  ["Memory", "/memory"],
  ["Actions", "/actions"],
  ["Permissions", "/mandate"],
] as const;
