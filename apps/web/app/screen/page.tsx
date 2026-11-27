"use client";
// Big-screen page (projector, 1280 x 720). Polls its route every 2 seconds, like every screen.
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";

const api = createClient("");

export default function BigScreen() {
  const { data: note, error } = usePoll(api.latestNote);
  return (
    <main className="screen">
      {error && <p className="muted">Can&apos;t reach the API: {error.message}</p>}
      {note === undefined && !error && <p className="muted">Loading…</p>}
      {note === null && <p className="big">Waiting for the first note</p>}
      {note && (
        <>
          <p className="big">{note.text}</p>
          {note.reply && <p className="reply">{note.reply}</p>}
          <p className="meta muted">{note.createdAt.replace("T", " ")}</p>
        </>
      )}
    </main>
  );
}
