"use client";
// Fair play (thryve-plan T4), on the big screen: who wins a steps leaderboard, how reachable a winning week is for
// each group, how early a slow week is caught. Totals over all users only. Shell — owner: screens.
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";

const api = createClient("");
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function FairPlayPage() {
  const { data: f, error } = usePoll(api.fairPlay, 10_000);
  return (
    <main>
      {error && <p className="muted">Can&apos;t reach the API: {error.message}</p>}
      {f && (
        <>
          <h1>Fair play</h1>
          <p className="muted">
            {f.source} · {f.users} users
          </p>
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>Users</th>
                <th>Top 100 by steps</th>
                <th>Bottom 100</th>
                <th>Wins a group of ten</th>
                <th>Winning weeks</th>
              </tr>
            </thead>
            <tbody>
              {f.clusters.map((c) => (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>{pct(c.shareOfUsers)}</td>
                  <td>{pct(c.shareOfTop100)}</td>
                  <td>{pct(c.shareOfBottom100)}</td>
                  <td>{pct(c.winsGroupOfTen)}</td>
                  <td>{pct(c.winningWeekRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Slow week from Monday and Tuesday: {pct(f.slowWeekMonTue.caught)} of low weeks caught, {pct(f.slowWeekMonTue.right)} of
            flags right. With Wednesday: {pct(f.slowWeekMonWed.caught)} and {pct(f.slowWeekMonWed.right)}.
          </p>
        </>
      )}
    </main>
  );
}
