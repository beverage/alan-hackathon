// The demo screen's timeline: one lane per hero, one row per event, oldest at the top. Events at the same minute
// read left to right by lane, and "showed up together" sits on one row in the lane of everyone in it. The screen
// keeps what it has shown (remember), so a card stays once it is answered or the next one comes. Plain code.
import type { ActionLog, Moment, ProjectorCurrent } from "@base/shared";

/** The three people on stage, each with a lane. Ids and names as in the pack's seed. */
export const HEROES = [
  { id: "sophie", name: "Sophie" },
  { id: "marc", name: "Marc" },
  { id: "lea", name: "Léa" },
] as const;

export type Event = { id: string; at: string; text: string; kind: "moment" | "companion" | "checkin" | "together"; lanes: number[] };

const prefix = { done: "", asked: "Asked first: ", refused: "Refused: ", undone: "Undone: " } as const;

export const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

const laneOf = (name: string) => HEROES.findIndex((h) => h.name === name);

// Oldest first, "together" after the check-ins that made it, then left to right. The sort is stable, so events of one
// lane at the same time keep the order they were given in: a card above what she did with it.
const inOrder = (events: Event[]) => {
  const last = (e: Event) => (e.kind === "together" ? 1 : 0);
  return events.sort((a, b) => a.at.localeCompare(b.at) || last(a) - last(b) || a.lanes[0]! - b.lanes[0]!);
};

/** What the routes give right now, oldest first. `logs` and `cards` hold each hero's log and open card, in HEROES order. */
export function timeline(p: ProjectorCurrent | undefined, logs: (ActionLog | undefined)[], cards: (Moment | null | undefined)[] = []): Event[] {
  const events: Event[] = HEROES.flatMap((_, i) => {
    const card = cards[i];
    return [
      ...(card ? [{ id: card.id, at: card.at, text: card.text, kind: "moment" as const, lanes: [i] }] : []),
      // the log comes newest first
      ...(logs[i]?.items ?? []).map((a) => ({ id: a.id, at: a.at, text: prefix[a.outcome] + a.text, kind: "companion" as const, lanes: [i] })).reverse(),
    ];
  });
  for (const c of p?.checkedIn ?? []) {
    const i = laneOf(c.name);
    if (i >= 0) events.push({ id: `in-${c.name}-${c.at}`, at: c.at, text: `${c.name} checked in`, kind: "checkin", lanes: [i] });
  }
  const t = p?.together;
  const lanes = (t?.names ?? []).map(laneOf).filter((i) => i >= 0);
  if (t && t.names.length >= 2 && lanes.length > 0) {
    const at = (p?.checkedIn ?? []).map((c) => c.at).sort().at(-1) ?? "";
    events.push({ id: `together-${at}`, at, text: `${joinNames(t.names)} showed up together · week ${t.streakWeeks} · +${t.berries} Berries`, kind: "together", lanes });
  }
  return inOrder(events);
}

/**
 * The screen's memory: `seen` is what it showed last, `fresh` what the routes give now. The log comes whole from its
 * route at every poll, so it is never kept. A card and a check-in don't (a card goes once answered or when the next
 * one comes, a check-in when its session is over), so the ones shown stay, in their newest wording, until the clock
 * goes back past them. Until the clock is known nothing shows, so nothing from before a Reset flashes by.
 * shortcut: a reload starts again from what the routes still give, and a Reset pressed on another screen can leave a
 * check-in made at the very time the clock goes back to; give the routes a history if the screen must survive those.
 */
export function remember(seen: Event[], fresh: Event[], clock: string | undefined): Event[] {
  if (!clock) return [];
  const byId = new Map(seen.filter((e) => e.kind !== "companion").map((e) => [e.id, e]));
  for (const e of fresh) byId.set(e.id, e);
  return inOrder([...byId.values()].filter((e) => e.at <= clock));
}
