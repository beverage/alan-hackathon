"use client";
// The club screen (spec 6), 1280 x 720: the sticker's code, the session, who checked in, "showed up together".
// Never anything about health. Shell — owner: screens. The QR needs a JS library (no native module): screens lane.
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";

const api = createClient("");

export default function Projector() {
  const { data: p, error } = usePoll(api.projector);
  return (
    <main className="screen">
      {error && <p className="muted">Can&apos;t reach the API: {error.message}</p>}
      {p && !p.session && <p className="big">No session right now</p>}
      {p?.session && (
        <>
          <p className="meta muted">
            {p.session.start}–{p.session.end} · {p.session.area}
          </p>
          <p className="big">{p.session.name}</p>
          <p className="reply">Scan to check in · {p.code}</p>
          {p.link && <p className="meta muted">{p.link}</p>}
          {p.checkedIn.map((c) => (
            <p key={c.name + c.at} className="meta">
              {c.name} is here
            </p>
          ))}
          {p.together && (
            <p className="reply">
              {p.together.names.join(" and ")} showed up together · {p.together.streakWeeks} weeks · +{p.together.berries} Berries
            </p>
          )}
        </>
      )}
    </main>
  );
}
