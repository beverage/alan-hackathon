"use client";
// Desk page: a staff member's working view. In the base it lists notes and can post one, to exercise the slice
// from a browser without a phone.
import { useState, type FormEvent } from "react";
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";
// shortcut: the demo's steps are the times of the stub moments, in the fixture's order (companion.md section 8);
// give the pack its own steps file when the fixture goes.
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const api = createClient("");
const steps = moments.map((m, i) => ({ at: m.moment.at, label: `${i + 1}. ${m.moment.at.slice(5, 16).replace("T", " ")} ${m.moment.memberId}` }));
const plus = (wall: string, minutes: number) => new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);

function DemoClock() {
  const { data } = usePoll(api.demoClock);
  const [busy, setBusy] = useState(false);
  const clock = data?.now;

  async function run(step: () => Promise<unknown>) {
    setBusy(true);
    try {
      await step();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <strong>Demo clock: {clock?.replace("T", " ") ?? "…"}</strong>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {steps.map((s) => (
          <button key={s.label} disabled={busy} onClick={() => run(() => api.setDemoClock({ now: s.at }))}>{s.label}</button>
        ))}
        <button disabled={busy || !clock} onClick={() => clock && run(() => api.setDemoClock({ now: plus(clock, 15) }))}>+15 min</button>
        <button disabled={busy} onClick={() => run(api.resetDemo)}>Reset</button>
      </div>
    </div>
  );
}

export default function Desk() {
  const { data: notes, error } = usePoll(api.notes);
  const { data: users } = usePoll(api.users, 30_000);
  const [userId, setUserId] = useState("s1");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function send(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      await api.createNote({ userId, text });
      setText("");
    } finally {
      setSending(false);
    }
  }

  return (
    <main>
      <h1>Desk</h1>
      <DemoClock />
      <form onSubmit={send} className="card">
        <select value={userId} onChange={(e) => setUserId(e.target.value)}>
          {users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note" style={{ flex: 1 }} />
        <button disabled={sending || !text.trim()}>Send</button>
      </form>
      {error && <p className="muted">Can&apos;t reach the API: {error.message}</p>}
      {notes?.map((n) => (
        <div key={n.id} className="card">
          <strong>{n.text}</strong>
          <div className="muted">{n.reply ?? "…"} · {n.userId} · {n.createdAt.replace("T", " ")}</div>
        </div>
      ))}
    </main>
  );
}
