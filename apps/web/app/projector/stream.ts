// The demo screen's event stream, one lane per hero: their companion log and their check-ins, newest first. Plain code.
import type { ActionLog, ProjectorCurrent } from "@base/shared";

/** The three people on stage, each with a lane. Ids and names as in the pack's seed. */
export const HEROES = [
  { id: "sophie", name: "Sophie" },
  { id: "marc", name: "Marc" },
  { id: "lea", name: "Léa" },
] as const;

export type Row = { at: string; text: string; kind: "companion" | "checkin" | "together" };

const prefix = { done: "", asked: "Asked first: ", refused: "Refused: ", undone: "Undone: " } as const;

export const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

export function stream(p: ProjectorCurrent | undefined, log: ActionLog | undefined, max = 8): Row[] {
  const rows: Row[] = [
    ...(log?.items ?? []).map((a) => ({ at: a.at, text: prefix[a.outcome] + a.text, kind: "companion" as const })),
    ...(p?.checkedIn ?? []).map((c) => ({ at: c.at, text: `${c.name} checked in`, kind: "checkin" as const })),
  ];
  const t = p?.together;
  if (t && t.names.length >= 2) {
    const at = (p?.checkedIn ?? []).map((c) => c.at).sort().at(-1) ?? "";
    rows.push({ at, text: `${joinNames(t.names)} showed up together · week ${t.streakWeeks} · +${t.berries} Berries`, kind: "together" });
  }
  const top = (r: Row) => (r.kind === "together" ? 1 : 0);
  return rows.sort((a, b) => b.at.localeCompare(a.at) || top(b) - top(a)).slice(0, max);
}

/** The club screen's data cut down to one person: their own check-in, and "together" only when they were in it. */
export const only = (p: ProjectorCurrent | undefined, name: string): ProjectorCurrent | undefined =>
  p && { ...p, checkedIn: p.checkedIn.filter((c) => c.name === name), together: p.together?.names.includes(name) ? p.together : null };
