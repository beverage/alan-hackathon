"use client";
// Desk page: a staff member's working view. In the base it lists notes and can post one, to exercise the slice
// from a browser without a phone.
import { useState, type FormEvent } from "react";
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";

const api = createClient("");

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
