// The demo screen's timeline: one lane per hero, one row per event, oldest at the top. Events at the same minute
// read left to right by lane, and "showed up together" sits on one row in the lane of everyone in it. Plain code.
import type { ActionLog, ProjectorCurrent } from "@base/shared";

/** The three people on stage, each with a lane. Ids and names as in the pack's seed. */
export const HEROES = [
  { id: "sophie", name: "Sophie" },
  { id: "marc", name: "Marc" },
  { id: "lea", name: "Léa" },
] as const;

export type Event = { id: string; at: string; text: string; kind: "companion" | "checkin" | "together"; lanes: number[] };

const prefix = { done: "", asked: "Asked first: ", refused: "Refused: ", undone: "Undone: " } as const;

export const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

const laneOf = (name: string) => HEROES.findIndex((h) => h.name === name);

/** Every event so far (or the last `max`), oldest first. `logs` holds each hero's log, in HEROES order. */
export function timeline(p: ProjectorCurrent | undefined, logs: (ActionLog | undefined)[], max = Infinity): Event[] {
  const events: Event[] = HEROES.flatMap((_, i) =>
    (logs[i]?.items ?? []).map((a) => ({ id: a.id, at: a.at, text: prefix[a.outcome] + a.text, kind: "companion" as const, lanes: [i] })),
  );
  for (const c of p?.checkedIn ?? []) {
    const i = laneOf(c.name);
    if (i >= 0) events.push({ id: `in-${c.name}`, at: c.at, text: `${c.name} checked in`, kind: "checkin", lanes: [i] });
  }
  const t = p?.together;
  const lanes = (t?.names ?? []).map(laneOf).filter((i) => i >= 0);
  if (t && t.names.length >= 2 && lanes.length > 0) {
    const at = (p?.checkedIn ?? []).map((c) => c.at).sort().at(-1) ?? "";
    events.push({ id: "together", at, text: `${joinNames(t.names)} showed up together · week ${t.streakWeeks} · +${t.berries} Berries`, kind: "together", lanes });
  }
  const last = (e: Event) => (e.kind === "together" ? 1 : 0);
  events.sort((a, b) => a.at.localeCompare(b.at) || last(a) - last(b) || a.lanes[0]! - b.lanes[0]! || a.id.localeCompare(b.id));
  return events.slice(-max);
}
