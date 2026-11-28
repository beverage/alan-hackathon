"use client";
// The clinician page (spec 1, thryve-plan T5): the plan and its approval, then a one-screen summary — sessions against
// the plan, the week strip, what stands out, her own words, wear days. Shell — owner: screens.
import { useParams } from "next/navigation";
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";

const api = createClient("");

export default function Clinician() {
  const { id } = useParams<{ id: string }>();
  const { data: v, error } = usePoll(() => api.clinicianView(id));
  return (
    <main>
      {error && <p className="muted">Can&apos;t reach the API: {error.message}</p>}
      {v && (
        <>
          <h1>{v.member.name}</h1>
          <section>
            <h2>Plan · {v.plan.status}</h2>
            <p>
              {v.plan.weeklyDose} sessions a week · rest {v.plan.restDays.join(", ") || "none"}
            </p>
            <ul>
              {v.plan.activityTypes.map((a) => (
                <li key={a.activityId}>
                  {a.label}: {a.reason} <span className="muted">({a.source})</span>
                </li>
              ))}
            </ul>
            <ul>
              {v.plan.limits.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            {v.plan.status !== "approved" && (
              <>
                <p className="muted">Nothing changes until you approve</p>
                <button onClick={() => void api.approvePlan(v.plan.id, { clinicianId: "claire" })}>Approve</button>
              </>
            )}
          </section>
          <section>
            <h2>Weeks</h2>
            <table>
              <thead>
                <tr>
                  <th>Week</th>
                  <th>Sessions</th>
                  <th>Pain</th>
                  <th>Sleep</th>
                  <th>Everyday steps</th>
                  <th>With</th>
                </tr>
              </thead>
              <tbody>
                {v.weeks.map((w) => (
                  <tr key={w.week}>
                    <td>{w.week}</td>
                    <td>
                      {w.sessions} of {w.planned}
                    </td>
                    <td>{w.pain ?? "–"}</td>
                    <td>{w.sleepMinutes === null ? "–" : `${Math.round(w.sleepMinutes / 6) / 10} h`}</td>
                    <td>{w.everydaySteps ?? "–"}</td>
                    <td>{w.paused ? "Paused" : w.with.join(", ") || "Alone"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">
              Simulated: {[...new Set(v.weeks.flatMap((w) => w.simulated))].join(", ") || "nothing"} · watch worn {v.wearDays} days
            </p>
          </section>
          <section>
            <h2>What stands out</h2>
            <ul>
              {v.standsOut.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Her words</h2>
            {v.checkups.map((c) => (
              <p key={c.id}>
                {c.week} · pain {c.pain} · “{c.words}”
              </p>
            ))}
            {v.flags.map((f) => (
              <p key={f.id}>
                Flag ({f.kind}, {f.status}): “{f.words}”
              </p>
            ))}
            {v.pauses.map((p) => (
              <p key={p.week} className="muted">
                Paused {p.week}: {p.reason ?? "no reason given"}
              </p>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
