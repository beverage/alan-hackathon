// The demo screen's event stream: Sophie's companion log and the check-ins, newest first. Plain code, no model.
import type { ActionLog, ProjectorCurrent } from "@base/shared";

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
