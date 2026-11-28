// The companion's own words on its cards (companion.md, sections 4 and 8) — owner: ai.
// Plain code decides each moment and what it proposes; the model only words it, as a template with blanks. The wording
// is written once, when the demo clock reaches the moment (wordDue, from POST /api/demo/clock), and stored, so a 2-second
// poll never waits for the model and the card reads the same at every poll. On read, the blanks are filled from the
// card's own values, so the session and the friend stay the ones plain code picked.
import type { Provider } from "@base/core";
import type { Sql } from "@base/db";
import type { Moment } from "@base/shared";
import { isWearableCheck } from "./wearable-check-in.ts";
import { fillTemplate, wordTemplate } from "./move-together-ai.ts";

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

/** The values a card's blanks can take, from the card itself. Only the ones it has: a card without a friend has no
 *  {friend}. Names stay here: wordTemplate sends the blanks' names only. */
export function cardVars(m: Pick<Moment, "kind" | "friendName" | "session" | "replaces"> & { weeklyDose?: number | null }): Record<string, string> {
  const vars: Record<string, string> = {};
  if (m.kind === "dose_reached" && m.weeklyDose != null) vars.dose = String(m.weeklyDose);
  if (m.friendName) vars.friend = m.friendName;
  if (m.session) {
    vars.activity = m.session.activity;
    vars.start = m.session.start;
    vars.day = weekday(m.session.date);
  }
  if (m.replaces && m.session) {
    const withFriend = (name: string | null) => (name ? ` with ${name}` : "");
    vars.from = `${weekday(m.replaces.date)}'s ${m.replaces.activity}${withFriend(m.replaces.friendName)}`;
    vars.to = `${weekday(m.session.date)}'s ${m.session.activity}${withFriend(m.friendName)}`;
  }
  return vars;
}

/** Cards the model never words: a yes to them changes what the companion may do on its own (the mandate), so their
 *  exact terms ("every week from now on… you can undo each one") stay the fixed text plain code wrote. */
export const NEVER_WORDED: readonly Moment["kind"][] = ["standing_offer"];

/** `value` as a whole word: not inside another word ("Al" never matches in "Also", "Run" never in "Running"). */
const wholeWord = (value: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");

/** The card's own text with its values taken out ("{friend} is walking at Montsouris on {day} at {start}. Join her?"),
 *  as the meaning the model keeps. Values are taken out as whole words, longest first. Null when the name of any
 *  member (`names`, plus the card's own friends) would still be in it, so no name ever reaches the model; the fixed
 *  line is used instead. */
export function meaningOf(m: Moment, vars: Record<string, string>, names: readonly string[] = []): string | null {
  let text = m.text;
  for (const [blank, value] of Object.entries(vars).sort((a, b) => b[1].length - a[1].length)) {
    text = text.replace(wholeWord(value), `{${blank}}`);
  }
  const people = [...names, m.friendName, m.replaces?.friendName].filter((n): n is string => !!n);
  const firstNames = people.flatMap((n) => [n, n.split(/\s+/)[0]!]).filter((n) => n.length > 1);
  return firstNames.some((n) => wholeWord(n).test(text)) ? null : text;
}

/** The card's text: the model's wording filled from the card, or the stored text when there is none or a blank has no
 *  value on this card (say the friend changed). */
export function wordedText(m: Moment & { weeklyDose?: number | null }, wording: string | null): string {
  if (m.kind === "dose_reached") {
    if (!wording?.includes("{dose}")) return m.text;
    // The approved target can change after the template was generated.
    wording = wording.replace(/\{dose\} sessions?\b/gi, m.weeklyDose === 1 ? "{dose} session" : "{dose} sessions");
  }
  return (wording && fillTemplate(wording, cardVars(m))) ?? m.text;
}

/** What wordDue needs from the private store, passed in so this module stays out of it (the private module imports
 *  wordedText from here). */
export type WordingStore = {
  /** Members and moment ids whose time is in (from, to] and that have no wording yet. */
  toWord(sql: Sql, from: string, to: string): Promise<{ memberId: string; momentId: string }[]>;
  /** Her cards as she would see them at `to` (a slow start only when her data agrees). */
  cards(sql: Sql, memberId: string, to: string): Promise<(Moment & { weeklyDose?: number | null })[]>;
  care(sql: Sql, memberId: string, to: string): Promise<"carry_on" | "ease_off" | "see_doctor">;
  /** Every member's name, so none reaches the model in a card's meaning. */
  names(sql: Sql): Promise<string[]>;
  wordOnce(sql: Sql, momentId: string, generate: () => Promise<string | null>): Promise<boolean>;
};

/**
 * A step of the demo clock from `from` to `to`: the model words each moment that came in between, once, all in
 * parallel; each call has its 8-second timeout and a refused or failed wording keeps the fixed text. Nothing is worded
 * at "talk to a doctor" (the fixed doctor line stands), no NEVER_WORDED card, and nothing with the stub provider, whose
 * one answer fits no card. A failure of one card, the model's or the database's, leaves that card's fixed text and
 * never fails the step. Returns how many moments were worded.
 */
export async function wordDue(sql: Sql, model: Provider, store: WordingStore, from: string, to: string): Promise<number> {
  if (to <= from || model.name === "stub") return 0;
  const due = await store.toWord(sql, from, to);
  if (due.length === 0) return 0;
  const names = await store.names(sql);
  const byMember = new Map<string, Set<string>>();
  for (const d of due) byMember.set(d.memberId, (byMember.get(d.memberId) ?? new Set()).add(d.momentId));
  const jobs: Promise<boolean>[] = [];
  for (const [memberId, ids] of byMember) {
    const care = await store.care(sql, memberId, to);
    if (care === "see_doctor") continue;
    for (const card of await store.cards(sql, memberId, to)) {
      if (!ids.has(card.id) || isWearableCheck(card.id) || NEVER_WORDED.includes(card.kind)) continue;
      jobs.push(store.wordOnce(sql, card.id, async () => {
        const vars = cardVars(card);
        const meaning = meaningOf(card, vars, names) ?? undefined;
        return wordTemplate(model, { kind: card.kind, blanks: Object.keys(vars), level: care, meaning });
      }).catch(() => false));
    }
  }
  return (await Promise.all(jobs)).filter(Boolean).length;
}
