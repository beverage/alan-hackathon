// The weekly check-up (spec 5): a pain score and a few words (the keyboard's dictation works). Owner: screens.
// Starts empty: no score is chosen for the member and the words are theirs. What comes back is the route's fixed
// sentence; the "paused" tiles show only when the route says it flagged the answer.
import { useState, type ReactNode } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { CheckupResult } from "@base/shared";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { useUser } from "../lib/session.ts";
import { Body, Button, Card, Heading, Input, Label, Muted, Note, NoteText, Notice, PauseIcon, Problem, Row, Screen, theme } from "../lib/ui.tsx";

const SCORES = Array.from({ length: 11 }, (_, i) => i);

export default function Checkup() {
  const me = useUser();
  const [pain, setPain] = useState<number | null>(null);
  const [words, setWords] = useState("");
  const [result, setResult] = useState<CheckupResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!me || pain === null) return;
    setBusy(true);
    try {
      setResult(await api().createCheckup({ memberId: me.id, pain, words: words.trim() }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (result)
    return (
      <Screen>
        <Bubble mine>
          {`Pain ${result.checkup.pain}.`}
          {result.checkup.words ? ` ${result.checkup.words}` : ""}
        </Bubble>
        <Bubble>{result.message}</Bubble>
        {result.flagged && (
          <Row style={{ gap: theme.space.gap, alignItems: "stretch" }}>
            <Card tone="neutral" style={{ flex: 1 }}>
              <Row style={{ gap: 8 }}>
                <PauseIcon />
                <Body style={{ fontWeight: theme.font.weight.heavy }}>Streaks paused</Body>
              </Row>
              <Muted>Ready when you are. Friends only see &quot;paused&quot;.</Muted>
            </Card>
            <Card tone="good" style={{ flex: 1 }}>
              <Body style={{ fontWeight: theme.font.weight.heavy }}>Gentler picks</Body>
              <Muted>Invitations off until your next check-up.</Muted>
            </Card>
          </Row>
        )}
        <Note>
          <NoteText>{result.whoSees}</NoteText>
        </Note>
        <Button title="Back home" onPress={() => router.back()} />
        <Notice>{NOTICE}</Notice>
      </Screen>
    );

  const c = theme.color;
  return (
    <Screen>
      <Bubble>{`Hi${me ? ` ${me.name}` : ""}! How was your back this week?`}</Bubble>

      <Card style={{ gap: 14 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Label>Pain this week</Label>
          <Text style={{ fontSize: theme.font.size.big, fontWeight: theme.font.weight.heavy, color: pain === null ? c.textTertiary : c.primary }}>
            {pain === null ? "–" : pain}
            <Text style={{ fontSize: theme.font.size.small, color: c.textTertiary }}> / 10</Text>
          </Text>
        </Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
          {SCORES.map((n) => {
            const on = pain === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Pain ${n} of 10`}
                accessibilityState={{ selected: on }}
                onPress={() => setPain(n)}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: on ? c.primary : n <= 3 ? c.good : n <= 6 ? c.berries : c.streak,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Text style={{ fontSize: theme.font.size.body, fontWeight: theme.font.weight.heavy, color: on ? c.onPrimary : c.text }}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <Row style={{ justifyContent: "space-between" }}>
          <Muted>No pain</Muted>
          <Muted>Worst pain</Muted>
        </Row>
      </Card>

      <View style={{ gap: 8 }}>
        <Heading style={{ fontSize: theme.font.size.body }}>Anything else? In your own words</Heading>
        <Input
          value={words}
          onChangeText={setWords}
          multiline
          maxLength={500}
          placeholder="Optional"
          style={{ minHeight: 110, textAlignVertical: "top" }}
        />
      </View>

      <Note>
        <NoteText>Your clinician sees this answer. Your friends never do.</NoteText>
      </Note>
      <Button title={busy ? "Sending…" : "Send"} disabled={!me || pain === null || busy} onPress={send} />
      {pain === null && <Muted style={{ textAlign: "center" }}>Pick a number to send.</Muted>}
      {error && <Problem>That didn&apos;t go through. Your answer is still here; try again in a moment. ({error})</Problem>}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}

/** A chat-like line: the app's question and reply on the left, the member's own answer on the right. */
function Bubble({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  const c = theme.color;
  return (
    <View
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "88%",
        backgroundColor: mine ? c.primary : c.surface,
        borderRadius: theme.radius.bubble,
        borderBottomLeftRadius: mine ? theme.radius.bubble : theme.radius.bubbleTail,
        borderBottomRightRadius: mine ? theme.radius.bubbleTail : theme.radius.bubble,
        paddingHorizontal: 16,
        paddingVertical: 12,
        ...(mine ? theme.shadow.none : theme.shadow.card),
      }}
    >
      <Text style={{ fontSize: theme.font.size.body, lineHeight: 22, color: mine ? c.onPrimary : c.text }}>{children}</Text>
    </View>
  );
}
