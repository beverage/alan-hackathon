// What the companion remembers (companion.md, section 13), as plain code: how each event moves the weights, how the
// rows add up at a time, the text of each line, and what memory keeps out of a proposal. No model and no database:
// move-together-private.ts reads and writes the rows. Owner: ai (cards/ai.md).
import type { MemoryLine } from "@base/shared";
import { say } from "./move-together-words.ts";

export type MemoryKind = MemoryLine["kind"];

/** What happened, in the words of the remembering table. A check-in is not here: recall reads it from check_in. */
export type MemoryEvent =
  | { kind: "yes"; activity: string; start: string; friendId: string | null }
  | { kind: "not_this_one"; activity: string }
  | { kind: "bad_time"; start: string }
  | { kind: "not_for_me"; activity: string }
  | { kind: "loved_it"; activity: string }
  | { kind: "undone"; activity: string; start: string };

/** One stored row: a weight that moves, her own text, or `forgets` when she deleted the line. */
export type MemoryRow = { kind: MemoryKind; key: string; weight: number; text: string; at: string; forgets: boolean };

/** The steps, to tune at a sync. */
export const STEP = { yes: 0.2, notThisOne: -0.2, badTime: -0.5, notForMe: -0.5, lovedIt: 0.2, undone: -0.2, checkIn: 0.1 } as const;

/** The rows an event writes. Nothing for "not feeling well" or a no-show: easing off and backing off handle those. */
export function rowsFor(e: MemoryEvent, at: string): MemoryRow[] {
  const row = (kind: MemoryKind, key: string, weight: number): MemoryRow => ({ kind, key, weight, text: "", at, forgets: false });
  switch (e.kind) {
    case "yes":
      return [row("activity", e.activity, STEP.yes), row("hour", e.start, STEP.yes), ...(e.friendId ? [row("friend", e.friendId, STEP.yes)] : [])];
    case "not_this_one":
      return [row("activity", e.activity, STEP.notThisOne)];
    case "bad_time":
      return [row("hour", e.start, STEP.badTime)];
    case "not_for_me":
      return [row("activity", e.activity, STEP.notForMe)];
    case "loved_it":
      return [row("activity", e.activity, STEP.lovedIt)];
    case "undone":
      return [row("activity", e.activity, STEP.undone), row("hour", e.start, STEP.undone)];
  }
}

/** The event an answer to a moment stands for, if any. `session` is the moment's session, already resolved. */
export function eventFor(
  moment: { kind: string; action: string | null },
  choice: string,
  session: { activity: string; start: string } | null,
  friendId: string | null,
): MemoryEvent | null {
  if (!session) return null;
  const { activity, start } = session;
  if (choice === "yes" && (moment.action === "book" || moment.action === "swap_gentler")) return { kind: "yes", activity, start, friendId };
  if (choice === "not_this_one") return { kind: "not_this_one", activity };
  if (choice === "bad_time") return { kind: "bad_time", start };
  if (choice === "not_for_me") return { kind: "not_for_me", activity };
  if (choice === "loved_it") return { kind: "loved_it", activity };
  return null;
}

/** The id of the line for one kind and key: stable, so the screen can delete it. */
export const lineId = (kind: MemoryKind, key: string) => `mem-${kind}-${key}`;

const clamp = (w: number) => Math.max(-1, Math.min(1, Math.round(w * 100) / 100));

export type Weights = Record<Exclude<MemoryKind, "answer">, Record<string, number>>;

/** Adds the rows up to `now`, in time order. A `forgets` row starts the line again from nothing, so neither an older
 *  row nor an older check-in brings it back. Lines at weight 0 with no text of hers are left out. */
export function fold(
  memberId: string,
  rows: MemoryRow[],
  now: string,
  labels: { activity: Record<string, string>; friend: Record<string, string> },
): { lines: MemoryLine[]; weights: Weights } {
  const acc = new Map<string, { kind: MemoryKind; key: string; weight: number; text: string; at: string }>();
  for (const r of rows.filter((r) => r.at <= now).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) {
    const id = lineId(r.kind, r.key);
    if (r.forgets) {
      acc.delete(id);
      continue;
    }
    const a = acc.get(id) ?? { kind: r.kind, key: r.key, weight: 0, text: "", at: r.at };
    a.weight = clamp(a.weight + r.weight);
    if (r.text) a.text = r.text;
    a.at = r.at;
    acc.set(id, a);
  }
  const weights: Weights = { activity: {}, hour: {}, friend: {} };
  const lines: MemoryLine[] = [];
  for (const [id, a] of acc) {
    if (a.kind !== "answer") weights[a.kind][a.key] = a.weight;
    if (a.kind !== "answer" && a.weight === 0 && !a.text) continue;
    const text = a.text || lineText(a.kind, a.key, a.weight, labels);
    if (text) lines.push({ id, memberId, kind: a.kind, key: a.key, text, weight: a.kind === "answer" ? 0 : a.weight, at: a.at });
  }
  lines.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
  return { lines, weights };
}

/** A line's fixed sentence. Her answers carry their own text, so they have none here. */
function lineText(kind: MemoryKind, key: string, w: number, labels: { activity: Record<string, string>; friend: Record<string, string> }): string {
  if (kind === "activity") return say(w > 0 ? "memoryLikesActivity" : "memoryNotActivity", { activity: labels.activity[key] ?? key });
  if (kind === "hour") return say(w > 0 ? "memoryGoodHour" : "memoryBadHour", { start: key });
  if (kind === "friend") return say(w > 0 ? "memoryLikesFriend" : "memoryLessFriend", { friend: labels.friend[key] ?? key });
  return "";
}

/** Below this, memory keeps an activity or an hour out of every proposal (companion.md, section 13). */
export const KEEP_OUT = -0.5;

/** Whether memory lets a candidate through to the ranker. Plain code, before the ranker sees it. */
export const memoryAllows = (w: Weights, s: { activity: string; start: string }) =>
  (w.activity[s.activity] ?? 0) > KEEP_OUT && (w.hour[s.start] ?? 0) > KEEP_OUT;

/** Friends she likes going with first, for the fixed order before ranking. */
export const friendWeight = (w: Weights, friendIds: string[]) => Math.max(0, ...friendIds.map((f) => w.friend[f] ?? 0));
