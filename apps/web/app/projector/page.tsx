"use client";
// The demo screen, projected (1440 x 810, scaled to fit). Left: a QR to the product's landing page. Right: one lane per
// hero (Sophie, Marc, Léa), one row per event, oldest at the top, so it reads down and across in time; then the clock
// controls. The timeline scrolls: it keeps every event and glides to the newest; the right
// arrow key is "Next step". The iOS Simulator runs as its own window beside this one. It shows the companions' logs,
// so it is the presenters' screen, not a shared club screen. ?demo=empty|here|together shows sample data.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ActionLog, createClient, type ProjectorCurrent } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { renderSVG } from "uqr";
import { dayTime, nextStep, plus, steps } from "@/demo-steps.ts";
import { demoLog, demoSamples } from "./demo.ts";
import { HEROES, timeline } from "./stream.ts";
import s from "./projector.module.css";

const api = createClient("");
const W = 1440;
const H = 810;
const JUMPS = [
  { label: "+1 h", minutes: 60 },
  { label: "+6 h", minutes: 360 },
  { label: "+1 day", minutes: 1440 },
];
const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap";
// "2026-12-08T12:30:00" → "Tue 12:30": the stream spans days, so each row says which.
const shortTime = (wall: string) =>
  `${new Date(`${wall}Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} ${wall.slice(11, 16)}`;
const TINTS = ["var(--avatar-1)", "var(--avatar-2)", "var(--avatar-3)"];
const TAGS = { companion: "Companion", checkin: "Check-in", together: "Together" } as const;

// The QR leads to the landing page at the root of wherever this screen is served.
function Landing() {
  const [qr, setQr] = useState<{ svg: string; host: string } | null>(null);
  useEffect(() => {
    const url = new URL("/", window.location.origin);
    setQr({ svg: renderSVG(url.toString(), { ecc: "M", border: 4, whiteColor: "#FFFFFF", blackColor: "#1B1A3A" }), host: url.host });
  }, []);
  return (
    <section className={s.left}>
      <div className={s.card}>
        <div className={s.qr} role="img" aria-label="QR code to the Move Together page" dangerouslySetInnerHTML={{ __html: qr?.svg ?? "" }} />
      </div>
      <div className={s.caption}>
        <div className={`${s.h} ${s.scan}`}>Move Together</div>
        <div className={s.sub}>Scan to see the app</div>
        <div className={s.sub}>{qr?.host}</div>
      </div>
    </section>
  );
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

// Next step, the time jumps and Reset move the demo clock; the phones and this screen follow within 2 seconds.
function Controls({ clock, sound }: { clock: string | undefined; sound: ReturnType<typeof useChime> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = clock ? nextStep(clock) : null;
  const run = useCallback((step: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(false);
    step().then(
      () => setBusy(false),
      () => {
        setBusy(false);
        setFailed(true);
      },
    );
  }, []);
  const goNext = useCallback(() => {
    if (next && !busy) run(() => api.setDemoClock({ now: next.at }));
  }, [next, busy, run]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "ArrowRight" && goNext();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext]);
  const n = next ? steps.indexOf(next) + 1 : null;
  return (
    <div className={s.controls}>
      <button type="button" className={s.control} onClick={goNext} disabled={busy || !next}>
        {n ? `Next step (${n} of ${steps.length}) →` : "Last step done"}
      </button>
      {JUMPS.map((j) => (
        <button key={j.label} type="button" className={s.control} disabled={busy || !clock} onClick={() => clock && run(() => api.setDemoClock({ now: plus(clock, j.minutes) }))}>
          {j.label}
        </button>
      ))}
      <button type="button" className={s.control} disabled={busy} onClick={() => run(api.resetDemo)}>
        Reset demo
      </button>
      <button type="button" className={s.control} onClick={sound.enable} aria-pressed={sound.on}>
        {sound.on ? "Sound on ✓" : "Sound on"}
      </button>
      {failed && <span className={s.failed}>That didn&apos;t go through. Try again</span>}
    </div>
  );
}

function Stage({ p, logs, clock }: { p: ProjectorCurrent | undefined; logs: (ActionLog | undefined)[]; clock: string | undefined }) {
  const sound = useChime();
  const events = timeline(p, logs);
  // Keep the newest event in view whenever the timeline or its frame changes size (a new event, Reset, the styles
  // arriving). The first time it jumps; after that it glides. Polls that change nothing don't resize it.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    const inner = el?.firstElementChild;
    if (!el || !inner) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTop = el.scrollHeight; // start at the newest, even before the first frame is drawn
    let settled = false;
    const ro = new ResizeObserver(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: settled && !reduce ? "smooth" : "auto" });
      settled ||= el.scrollHeight > el.clientHeight;
    });
    ro.observe(inner);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const together = p?.together && p.together.names.length >= 2 ? p.together.names.join("|") : null;
  const last = useRef<string | null>(null);
  const { play } = sound;
  useEffect(() => {
    if (together && together !== last.current) play();
    last.current = together;
  }, [together, play]);

  return (
    <div className={s.stage}>
      <svg className={s.deco} width={W} height={H} viewBox={`0 0 ${W} ${H}`} overflow="visible" aria-hidden="true">
        <circle cx="1320" cy="-40" r="300" fill="var(--primary)" opacity="0.35" />
        <circle cx="120" cy="760" r="180" fill="var(--primary)" opacity="0.18" />
      </svg>
      <div className={s.grid}>
        <Landing />
        <section className={s.right}>
          <div className={`${s.h} ${s.clock}`}>{clock ? dayTime(clock) : "…"}</div>
          <div ref={scroller} className={s.scroller}>
          <div className={s.timeline} role="list" aria-live="polite" style={{ gridTemplateRows: `auto repeat(${Math.max(events.length, 1)}, min-content)` }}>
            {HEROES.map((h, i) => (
              <div key={`bg-${h.id}`} className={s.laneBg} style={{ gridColumn: i + 1 }} aria-hidden="true" />
            ))}
            {HEROES.map((h, i) => (
              <div key={h.id} className={s.laneHead} style={{ gridColumn: i + 1 }}>
                <span className={s.avatar} style={{ background: TINTS[i] }}>{h.name.slice(0, 1)}</span>
                <span className={`${s.h} ${s.laneName}`}>{h.name}</span>
              </div>
            ))}
            {events.length === 0 && <div className={s.empty}>Nothing yet. Press Next step to start.</div>}
            {events.flatMap((e, r) =>
              e.lanes.map((l) => (
                <div key={`${e.id}|${e.at}|${l}`} role="listitem" className={`${s.row} ${s[e.kind] ?? ""} ${s.enter}`} style={{ gridRow: r + 2, gridColumn: l + 1 }}>
                  <span className={s.meta}>
                    {shortTime(e.at)} · {TAGS[e.kind]}
                  </span>
                  {e.text}
                </div>
              )),
            )}
          </div>
          </div>
          <Controls clock={clock} sound={sound} />
          <div className={s.notice}>A hackathon prototype with made-up data. Not a product, not medical advice.</div>
        </section>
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
  const { data: projector } = usePoll(api.projector);
  // One poll per hero: three hooks in a fixed order.
  const { data: sophie } = usePoll(() => api.actions(HEROES[0].id));
  const { data: marc } = usePoll(() => api.actions(HEROES[1].id));
  const { data: lea } = usePoll(() => api.actions(HEROES[2].id));
  const { data: clock } = usePoll(api.demoClock);
  const demo = useSearchParams().get("demo");
  const sample = demo === "empty" || demo === "here" || demo === "together" ? demoSamples[demo] : null;
  return (
    <Fitted>
      <Stage p={sample ?? projector} logs={sample ? [ActionLog.parse(demoLog), undefined, undefined] : [sophie, marc, lea]} clock={clock?.now} />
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
