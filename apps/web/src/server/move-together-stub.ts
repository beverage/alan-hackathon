// Helpers the delegate's stub routes share. Stub only: the real routes read the database and the private store.
// shortcut: plan, sharing and mandate come from the fixtures, not the member's rows; replace with the real reads.
import type { AgentAction, DelegateAction, RefusalReason } from "@base/shared";
import mandate from "@packs/move-together/fixtures/mandate.json" with { type: "json" };
import plan from "@packs/move-together/fixtures/plan.json" with { type: "json" };
import member from "@packs/move-together/fixtures/sharing.json" with { type: "json" };
import timetable from "@packs/move-together/fixtures/timetable.json" with { type: "json" };
import { say } from "./move-together-words.ts";

export const stubMember = member;
export const levelOf = (action: DelegateAction) => (mandate.entries.find((e) => e.action === action)?.level ?? "ask") as "auto" | "ask" | "never";
export const planHasLabel = (label: string) => plan.activityTypes.some((t) => t.label === label);
export const planHasId = (id: string) => plan.activityTypes.some((t) => t.activityId === id);

/** Undo works until two hours before the session; null once that has passed. */
export function undoUntil(at: string, date: string, start: string): string | null {
  const t = new Date(`${date}T${start}:00Z`);
  t.setUTCHours(t.getUTCHours() - 2);
  const until = t.toISOString().slice(0, 19);
  return until > at ? until : null;
}

export const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

export const refusalText = (reason: RefusalReason, activity: string) => say(`refused_${reason}`, { activity });

/** The activity her words name, by the first five letters of a word of its label ("interval" finds "intervals").
 *  The real route asks readIntent instead. */
export function activityIn(text: string): { id: string; label: string } | null {
  const stems = (t: string) => (t.toLowerCase().match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 5));
  const said = new Set(stems(text));
  const hits = timetable.activity_types
    .map((a) => ({ id: a.id, label: a.label, n: stems(a.label).filter((w) => said.has(w)).length }))
    .filter((a) => a.n > 0)
    .sort((x, y) => y.n - x.n);
  return hits[0] ? { id: hits[0].id, label: hits[0].label } : null;
}

export type Line = Omit<AgentAction, "id" | "memberId" | "at">;
