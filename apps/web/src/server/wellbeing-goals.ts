import type { Sql } from "@base/db";
import { changeWellbeingGoal, wellbeingGoals, type WellbeingKind } from "./move-together-private.ts";
import { say } from "./move-together-words.ts";

export async function wellbeingSpeech(sql: Sql, memberId: string, text: string, at: string): Promise<string | null> {
  const words = text.trim().replaceAll("’", "'").replace(/\s+/g, " ");
  const read = words.match(/^(?:show (?:me )?my|what (?:are|is) my|what's my|how am i doing (?:on|with) my) (wellbeing|mental|social) goals?[?!.]?$/i);
  const set = words.match(/^(?:please )?set my (mental|social) goal to ([^?!;]{1,100}?) ([1-7]) days? (?:a|per) week[.!]?$/i);
  const remove = words.match(/^(?:please )?(?:remove|delete|stop) my (mental|social) goal[.!]?$/i);
  const report = words.match(/^i (?:completed|did|finished) my (mental|social) goal today[.!]?$/i);
  if (!(read || set || remove || report))
    return /\b(?:set|remove|report|complete)\b.*\b(?:wellbeing|mental|social) goals?\b/i.test(words) ? say("wellbeingHint") : null;

  const kind = (set || remove || report)?.[1]?.toLowerCase() as WellbeingKind | undefined;
  const lead: string[] = [];
  if (kind) {
    const change = set ? { action: set[2]!.trim(), target: Number(set[3]) } : remove ? "remove" : "complete";
    const outcome = await changeWellbeingGoal(sql, memberId, kind, at, change);
    if (remove) return say("wellbeingRemoved", { kind });
    if (outcome === "missing") return [say("wellbeingMissing", { kind }), say("wellbeingHint")].join("\n");
    if (report) lead.push(say(outcome === "already" ? "wellbeingDuplicate" : "wellbeingToday", { kind }));
  }
  const scope = kind ?? read?.[1]?.toLowerCase();
  const goals = (await wellbeingGoals(sql, memberId, at)).filter(g => scope === "wellbeing" || g.kind === scope);
  if (!goals.length) return [scope === "wellbeing" ? say("wellbeingEmpty") : say("wellbeingMissing", { kind: scope! }), say("wellbeingHint")].join("\n");
  for (const goal of goals) lead.push(say("wellbeingStatus", { kind: goal.kind, action: goal.action, target: goal.target, done: goal.completed }), say("wellbeingManage", { kind: goal.kind }));
  return lead.join("\n");
}
