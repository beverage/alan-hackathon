"use client";
// The demo screen, projected (1440 x 810, scaled to fit). Left: a QR to the product's landing page. Right: one lane per
// hero (Sophie, Marc, Léa), one row per event (a card on their phone, a line of their companion's log, a check-in),
// oldest at the top, so it reads down and across in time; then the clock controls. The timeline scrolls: it keeps
// every event it has shown and glides to the newest, and only Reset or a step back takes one away. The right arrow
// key is "Next step". The iOS Simulator runs as its own window beside this one. It shows the companions' cards and
// logs, so it is the presenters' screen, not a shared club screen. ?demo=empty|here|together shows sample data.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ActionLog, createClient, type Moment, type ProjectorCurrent } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import { renderSVG } from "uqr";
import { START_HINT, currentStep, dayTime, nextStep, plus, steps } from "@/demo-steps.ts";
import { demoLog, demoSamples } from "./demo.ts";
import { HEROES, remember, timeline, type Event } from "./stream.ts";
import s from "./projector.module.css";

const api = createClient("", (url, init) => {
  const headers = new Headers(init?.headers);
  headers.set("x-move-together-surface", "projector");
  return fetch(url, { ...init, headers });
});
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
const TAGS = { moment: "Card on the phone", companion: "Companion", checkin: "Check-in", together: "Together" } as const;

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

// Next step, the time jumps and Reset move the demo clock. The clock here shows a press's own answer at once (onClock),
// so a press never looks lost; the lanes and the phones follow within 2 seconds.
type ControlsProps = { clock: string | undefined; onClock: (now: string) => void; onReset: () => void; sound: ReturnType<typeof useChime> };

function Controls({ clock, onClock, onReset, sound }: ControlsProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = clock ? nextStep(clock) : null;
  const run = useCallback(
    (step: () => Promise<{ now: string }>) => {
      setBusy(true);
      setFailed(false);
      step().then(
        (c) => {
          onClock(c.now);
          setBusy(false);
        },
        () => {
          setBusy(false);
          setFailed(true);
        },
      );
    },
    [onClock],
  );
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
      <button type="button" className={s.control} disabled={busy} onClick={() => run(() => api.resetDemo().then((c) => (onReset(), c)))}>
        Reset demo
      </button>
      <button type="button" className={s.control} onClick={sound.enable} aria-pressed={sound.on}>
        {sound.on ? "Sound on ✓" : "Sound on"}
      </button>
      {failed && <span className={s.failed}>That didn&apos;t go through. Try again</span>}
    </div>
  );
}

type StageProps = {
  p: ProjectorCurrent | undefined;
  logs: (ActionLog | undefined)[];
  cards: (Moment | null | undefined)[];
  clock: string | undefined;
  onClock: (now: string) => void;
  onReset: () => void;
  sound: ReturnType<typeof useChime>;
};

function Stage({ p, logs, cards, clock, onClock, onReset, sound }: StageProps) {
  const together = p?.together && p.together.names.length >= 2 ? p.together.names.join("|") : null;
  const last = useRef<string | null>(null);
  const { play } = sound;
  useEffect(() => {
    if (together && together !== last.current) play();
    last.current = together;
  }, [together, play]);

  // What the screen has shown stays (remember). In a ref, updated while rendering: remembering the same events twice
  // changes nothing, so a second render does no harm.
  const step = clock ? currentStep(clock) : null;
  const seen = useRef<Event[]>([]);
  const events = (seen.current = remember(seen.current, timeline(p, logs, cards), clock));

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
            <div className={s.timeline} role="list" aria-live="polite" style={{ gridTemplateRows: `auto repeat(${Math.max(events.length, 1)}, min-content) minmax(0, 1fr)` }}>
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
                  <div key={`${e.id}|${l}`} role="listitem" className={`${s.row} ${s[e.kind] ?? ""} ${s.enter}`} style={{ gridRow: r + 2, gridColumn: l + 1 }}>
                    <span className={s.meta}>
                      {shortTime(e.at)} · {TAGS[e.kind]}
                    </span>
                    {e.text}
                  </div>
                )),
              )}
            </div>
          </div>
          {/* What to do on the phones before the next press, for the people on stage. */}
          {clock && (
            <div className={s.hint}>
              <span className={s.hintStep}>{step ? `Step ${steps.indexOf(step) + 1} of ${steps.length} · ${step.title}` : "Before the first step"}</span>
              {step ? step.hint : START_HINT}
            </div>
          )}
          <Controls clock={clock} onClock={onClock} onReset={onReset} sound={sound} />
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

function Live({ sound, onReset }: { sound: ReturnType<typeof useChime>; onReset: () => void }) {
  const { data: projector } = usePoll(api.projector);
  // One poll per hero: three hooks in a fixed order.
  const { data: sophie } = usePoll(() => api.actions(HEROES[0].id));
  const { data: marc } = usePoll(() => api.actions(HEROES[1].id));
  const { data: lea } = usePoll(() => api.actions(HEROES[2].id));
  // The card open on each hero's phone, so a step shows here too: null once answered, at night and in incognito.
  const { data: sophieCard } = usePoll(() => api.moment(HEROES[0].id));
  const { data: marcCard } = usePoll(() => api.moment(HEROES[1].id));
  const { data: leaCard } = usePoll(() => api.moment(HEROES[2].id));
  const { data: polled } = usePoll(api.demoClock);
  // The time a press on this screen was answered with, shown until the polled clock next changes.
  const [jumped, setJumped] = useState<string | null>(null);
  useEffect(() => setJumped(null), [polled?.now]);
  const demo = useSearchParams().get("demo");
  const sample = demo === "empty" || demo === "here" || demo === "together" ? demoSamples[demo] : null;
  return (
    <Stage
      p={sample ?? projector}
      logs={sample ? [ActionLog.parse(demoLog), undefined, undefined] : [sophie, marc, lea]}
      cards={sample ? [] : [sophieCard?.moment, marcCard?.moment, leaCard?.moment]}
      clock={jumped ?? polled?.now}
      onClock={setJumped}
      onReset={onReset}
      sound={sound}
    />
  );
}

export default function Projector() {
  const sound = useChime();
  // Reset starts the screen again, its polls and what it remembers: the key gives Live a fresh start. The sound stays on.
  const [run, setRun] = useState(0);
  return (
    <div className={s.root}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <Suspense fallback={null}>
        <Fitted>
          <Live key={run} sound={sound} onReset={() => setRun((n) => n + 1)} />
        </Fitted>
      </Suspense>
    </div>
  );
}
