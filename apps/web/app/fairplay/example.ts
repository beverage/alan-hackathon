// "Why did I get this result?": two made-up players, scored under both rules in plain code.
// A winning week: this week's mean daily steps are at least 90% of the player's usual (thryve-plan, section 4).
export const WINNING_SHARE = 0.9;

export type Player = { name: string; usual: number; thisWeek: number };
export type Scored = Player & { ratio: number; winningWeek: boolean; stepsRank: number };

/** An example, made-up numbers: one at 3,000 a day who improves by 40%, one at 12,000 who stays flat. */
export const examplePlayers: Player[] = [
  { name: "Noor", usual: 3000, thisWeek: Math.round(3000 * 1.4) },
  { name: "Jules", usual: 12000, thisWeek: 12000 },
];

export function score(players: Player[]): Scored[] {
  const bySteps = [...players].sort((a, b) => b.thisWeek - a.thisWeek);
  return players.map((p) => {
    const ratio = p.thisWeek / p.usual;
    return { ...p, ratio, winningWeek: ratio >= WINNING_SHARE, stepsRank: bySteps.indexOf(p) + 1 };
  });
}
