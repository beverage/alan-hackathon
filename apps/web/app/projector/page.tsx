"use client";
// The club screen (spec 6): the session's QR and code, who is here, "showed up together". Never anything about health.
// Fixed 1440 x 810 stage, scaled to fit the window. ?demo=empty|here|together swaps in local samples for viewing.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient, type ProjectorCurrent } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { renderSVG } from "uqr";
import { plus, steps } from "@/demo-steps.ts";
import { demoSamples } from "./demo.ts";
import s from "./projector.module.css";

const api = createClient("");
const W = 1440;
const H = 810;
const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap";
const TINTS = ["var(--avatar-1)", "var(--avatar-2)", "var(--avatar-3)", "var(--avatar-4)"];

const streakOf = (n: string[]) => (n.length === 2 ? `${n[0]} and ${n[1]}'s streak` : "the group's streak");
const joinNames = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

function Qr({ link }: { link: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    try {
      const url = new URL(link, window.location.origin).toString();
      setSvg(renderSVG(url, { ecc: "M", border: 4, whiteColor: "#FFFFFF", blackColor: "#1B1A3A" }));
    } catch {
      setSvg(null);
    }
  }, [link]);
  return <div className={s.qr} role="img" aria-label="QR code to check in" dangerouslySetInnerHTML={{ __html: svg ?? "" }} />;
}

function chime(c: AudioContext) {
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime + i * 0.14;
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.75);
  });
}

// One action puts the demo back to its start (spec 6, check 5). The route does the work.
function ResetDemo() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  useEffect(() => {
    if (state !== "done" && state !== "failed") return;
    const t = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(t);
  }, [state]);
  const reset = () => {
    setState("busy");
    api.resetDemo().then(
      () => setState("done"),
      () => setState("failed"),
    );
  };
  const label = { idle: "Reset demo", busy: "Resetting…", done: "Demo reset ✓", failed: "Reset didn't go through. Try again" }[state];
  return (
    <button type="button" className={s.control} onClick={reset} disabled={state === "busy"}>
      {label}
    </button>
  );
}

// The demo clock's steps (companion.md, section 8), so the whole demo runs from this one screen.
function ClockSteps() {
  const { data } = usePoll(api.demoClock);
  const [busy, setBusy] = useState(false);
  const clock = data?.now;
  const go = (now: string) => {
    setBusy(true);
    api.setDemoClock({ now }).finally(() => setBusy(false));
  };
  return (
    <>
      <span className={s.clock}>{clock ? clock.slice(5, 16).replace("T", " ") : "…"}</span>
      {steps.map((st, i) => (
        <button key={st.at} type="button" className={s.control} title={st.label} disabled={busy} onClick={() => go(st.at)}>
          {i + 1}
        </button>
      ))}
      <button type="button" className={s.control} disabled={busy || !clock} onClick={() => clock && go(plus(clock, 15))}>
        +15 min
      </button>
    </>
  );
}

function useChime() {
  const ctx = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(false);
  const play = useCallback(() => {
    try {
      const c = ctx.current;
      if (!c || c.state !== "running") return;
      chime(c);
    } catch {
      /* never throw */
    }
  }, []);
  // The press also plays the chime once, so whoever sets up the screen hears that sound works.
  const enable = useCallback(() => {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx.current ??= new AC();
      void ctx.current.resume().then(play, () => {});
      setOn(true);
    } catch {
      /* blocked: stay silent */
    }
  }, [play]);
  return { on, enable, play };
}

function Stage({ p }: { p: ProjectorCurrent }) {
  const { on, enable, play } = useChime();
  const together = p.together && p.together.names.length >= 2 ? p.together : null;
  const key = together ? together.names.join("|") : null;
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (key && key !== last.current) play();
    last.current = key;
  }, [key, play]);

  return (
    <div className={s.stage}>
      <svg className={s.deco} width={W} height={H} viewBox={`0 0 ${W} ${H}`} overflow="visible" aria-hidden="true">
        <circle cx="1320" cy="-40" r="300" fill="var(--primary)" opacity="0.35" />
        <circle cx="1180" cy="860" r="220" fill="var(--primary)" opacity="0.22" />
        <circle cx="120" cy="760" r="180" fill="var(--primary)" opacity="0.18" />
      </svg>

      <div className={s.grid}>
        <section className={s.left}>
          {p.session ? (
            <>
              <div className={s.card}>
                {p.link && <Qr link={p.link} />}
                {p.code && <div className={`${s.h} ${s.code}`}>{p.code.slice(0, 3)} {p.code.slice(3)}</div>}
              </div>
              <div className={s.caption}>
                <div className={`${s.h} ${s.scan}`}>Scan to check in</div>
                <div className={s.sub}>{p.session.name}</div>
                <div className={s.sub}>
                  {p.session.area} · {p.session.start}–{p.session.end}
                </div>
              </div>
            </>
          ) : (
            <div className={`${s.h} ${s.scan}`}>No session right now</div>
          )}
        </section>

        <section className={s.right} aria-live="polite">
          {together ? (
            <div className={`${s.together} ${s.enter}`}>
              <div className={s.avatars}>
                {together.names.slice(0, 4).map((n, i) => (
                  <span key={n} className={s.avatar} style={{ background: TINTS[i % TINTS.length] }}>
                    {n.slice(0, 1)}
                  </span>
                ))}
              </div>
              <h1 className={`${s.h} ${s.headline}`}>
                {joinNames(together.names)}
                <br />
                showed up together
              </h1>
              <div className={s.chips}>
                <div className={`${s.chip} ${s.streak}`}>
                  <svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2.5c1.2 3.8 6 6 6 11a6 6 0 0 1-12 0c0-2.8 1.7-4.6 2.8-5.6.3 2 1.2 3.1 2.3 3.5-.4-3.3-.2-6.3.9-8.9z" fill="var(--flame)" />
                    <path d="M12 11c.8 2 3.4 3.1 3.4 5.6a3.4 3.4 0 0 1-6.8 0c0-1.6 1.1-2.6 1.9-3.1.2 1 .7 1.6 1.4 1.8-.4-1.6-.4-3.1.1-4.3z" fill="var(--flame-core)" />
                  </svg>
                  <div>
                    <div className={`${s.h} ${s.stat}`}>Week {together.streakWeeks}</div>
                    <div className={s.statCap}>{streakOf(together.names)}</div>
                  </div>
                </div>
                <div className={`${s.chip} ${s.berries}`}>
                  <svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="8.5" cy="14.5" r="4.5" fill="var(--berry-a)" />
                    <circle cx="15.5" cy="14.5" r="4.5" fill="var(--berry-b)" />
                    <circle cx="12" cy="9" r="4.5" fill="var(--berry-c)" />
                    <path d="M12 4.5V2.5l2.5-1" stroke="var(--berry-stem)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                  </svg>
                  <div>
                    <div className={`${s.h} ${s.stat}`}>+{together.berries}</div>
                    <div className={s.statCap}>Berries for the group</div>
                  </div>
                </div>
              </div>
            </div>
          ) : p.checkedIn.length > 0 ? (
            <div className={s.hereList}>
              <div className={s.avatars}>
                {p.checkedIn.slice(0, 6).map((c, i) => (
                  <span key={c.name + c.at} className={s.avatar} style={{ background: TINTS[i % TINTS.length] }}>
                    {c.name.slice(0, 1)}
                  </span>
                ))}
              </div>
              <h1 className={`${s.h} ${s.headline}`}>
                {joinNames(p.checkedIn.map((c) => c.name))} {p.checkedIn.length === 1 ? "is" : "are"} here
              </h1>
              <div className={s.invite}>Room for more. Scan the code whenever you like.</div>
            </div>
          ) : (
            <div className={s.hereList}>
              <h1 className={`${s.h} ${s.headline}`}>First one here starts the session</h1>
              <div className={s.invite}>Scan the code to check in. Friends who join are welcome too.</div>
            </div>
          )}
          <div className={s.lines}>
            <div className={s.privacy}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              Shared screen: no plans, pain scores or health reasons, ever.
            </div>
            <div className={s.notice}>A hackathon prototype with made-up data. Not a product, not medical advice.</div>
          </div>
        </section>
      </div>

      <div className={s.controls}>
        <ClockSteps />
        <ResetDemo />
        <button type="button" className={s.control} onClick={enable} aria-pressed={on}>
          {on ? "Sound on ✓" : "Sound on"}
        </button>
      </div>
    </div>
  );
}

function Fitted({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className={s.viewport}>
      <div
        className={s.scaler}
        style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale ?? 1})`, visibility: scale === null ? "hidden" : "visible" }}
      >
        {children}
      </div>
    </div>
  );
}

function Live() {
  const { data, error } = usePoll(api.projector);
  const demo = useSearchParams().get("demo");
  const sample = demo === "empty" || demo === "here" || demo === "together" ? demoSamples[demo] : null;
  const p = sample ?? data;
  return (
    <Fitted>
      {p ? <Stage p={p} /> : <div className={s.stage}><div className={s.wait}>{error ? "Waiting for the screen to connect" : ""}</div></div>}
    </Fitted>
  );
}

export default function Projector() {
  return (
    <div className={s.root}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <Suspense fallback={null}>
        <Live />
      </Suspense>
    </div>
  );
}
