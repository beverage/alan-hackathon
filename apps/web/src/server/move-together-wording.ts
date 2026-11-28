// The companion's own words on its cards (companion.md, sections 4 and 8) — owner: ai.
// Plain code decides each moment and what it proposes; the model only words it, as a template with blanks. The wording
// is written once, when the demo clock reaches the moment (wordDue, from POST /api/demo/clock), and stored, so a 2-second
// poll never waits for the model and the card reads the same at every poll. On read, the blanks are filled from the
// card's own values, so the session and the friend stay the ones plain code picked.
import type { Provider } from "@base/core";
import type { Sql } from "@base/db";
import type { Moment } from "@base/shared";
import { fillTemplate, wordTemplate } from "./move-together-ai.ts";

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

/** The values a card's blanks can take, from the card itself. Only the ones it has: a card without a friend has no
 *  {friend}. Names stay here: wordTemplate sends the blanks' names only. */
export function cardVars(m: Pick<Moment, "friendName" | "session" | "replaces">): Record<string, string> {
  const vars: Record<string, string> = {};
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

/** The card's own text with its values taken out ("{friend} is walking at Montsouris on {day} at {start}. Join her?"),
 *  as the meaning the model keeps. Null when a person's name would still be in it (a name that isn't a blank, such as
 *  the friend of a booking a swap gives up), so no name ever reaches the model; the fixed line is used instead. */
export function meaningOf(m: Moment, vars: Record<string, string>): string | null {
  let text = m.text;
  for (const [blank, value] of Object.entries(vars).sort((a, b) => b[1].length - a[1].length)) {
    text = text.split(value).join(`{${blank}}`);
  }
  const names = [m.friendName, m.replaces?.friendName].filter((n): n is string => !!n);
  return names.some((n) => text.includes(n)) ? null : text;
}

/** The card's text: the model's wording filled from the card, or the stored text when there is none or a blank has no
 *  value on this card (say the friend changed). */
export function wordedText(m: Moment, wording: string | null): string {
  return (wording && fillTemplate(wording, cardVars(m))) ?? m.text;
}

/** What wordDue needs from the private store, passed in so this module stays out of it (the private module imports
 *  wordedText from here). */
export type WordingStore = {
  /** Members and moment ids whose time is in (from, to] and that have no wording yet. */
  toWord(sql: Sql, from: string, to: string): Promise<{ memberId: string; momentId: string }[]>;
  /** Her cards as she would see them at `to` (a slow start only when her data agrees). */
  cards(sql: Sql, memberId: string, to: string): Promise<Moment[]>;
  care(sql: Sql, memberId: string, to: string): Promise<"carry_on" | "ease_off" | "see_doctor">;
  save(sql: Sql, momentId: string, wording: string): Promise<void>;
};

/**
 * A step of the demo clock from `from` to `to`: the model words each moment that came in between, once, all in
 * parallel; each call has its 8-second timeout and a refused or failed wording keeps the fixed text. Nothing is worded
 * at "talk to a doctor" (the fixed doctor line stands), nor with the stub provider, whose one answer fits no card.
 * Returns how many moments were worded.
 */
export async function wordDue(sql: Sql, model: Provider, store: WordingStore, from: string, to: string): Promise<number> {
  if (to <= from || model.name === "stub") return 0;
  const due = await store.toWord(sql, from, to);
  const byMember = new Map<string, Set<string>>();
  for (const d of due) byMember.set(d.memberId, (byMember.get(d.memberId) ?? new Set()).add(d.momentId));
  const jobs: Promise<boolean>[] = [];
  for (const [memberId, ids] of byMember) {
    const care = await store.care(sql, memberId, to);
    if (care === "see_doctor") continue;
    for (const card of await store.cards(sql, memberId, to)) {
      if (!ids.has(card.id)) continue;
      jobs.push((async () => {
        const vars = cardVars(card);
        const meaning = meaningOf(card, vars) ?? undefined;
        const template = await wordTemplate(model, { kind: card.kind, blanks: Object.keys(vars), level: care, meaning });
        if (!template) return false;
        await store.save(sql, card.id, template);
        return true;
      })());
    }
  }
  return (await Promise.all(jobs)).filter(Boolean).length;
}
