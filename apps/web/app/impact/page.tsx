"use client";
// Impact (companion.md, section 14), on the big screen: what the pool's weeks looked like without the app, and what
// they could look like with it. Grey is the baseline from the route; blue is worked out from it by simulate() under the
// assumptions the page states. Totals only. The same 1440 x 810 stage and variables as the fair-play page.
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import type { Impact } from "@base/shared";
import { simulate } from "./model";
import f from "../fairplay/fairplay.module.css";
import s from "./impact.module.css";

const api = createClient("");
const W = 1440;
const H = 810;
const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`; // the two low-week lines end under a point apart
const num = (x: number) => Math.round(x).toLocaleString("en-US");
const dayMonth = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Fitted({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className={f.viewport}>
      <div
        className={f.scaler}
        style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale ?? 1})`, visibility: scale === null ? "hidden" : "visible" }}
      >
        {children}
      </div>
    </div>
  );
}

// Two lines over the same weeks: the baseline and ours. The scale runs between round multiples of `step`, and starts
// under the lowest value, not at zero, so a flat baseline still reads.
function Lines({ base, ours, step, show, from, to }: { base: number[]; ours: number[]; step: number; show: (x: number) => string; from: string; to: string }) {
  const [w, h, left, right, top, bottom] = [620, 230, 64, 76, 12, 26];
  const floor = Math.floor((Math.min(...base, ...ours) * 0.8) / step) * step;
  const max = Math.ceil((Math.max(...base, ...ours) * 1.05) / step) * step;
  const x = (i: number) => left + (i * (w - left - right)) / (base.length - 1);
  const y = (v: number) => top + (1 - (v - floor) / (max - floor)) * (h - top - bottom);
  const path = (v: number[]) => v.map((p, i) => `${x(i)},${y(p)}`).join(" ");
  const ticks = [0, 0.5, 1].map((t) => floor + t * (max - floor));
  const lastBase = base[base.length - 1]!;
  const lastOurs = ours[ours.length - 1]!;
  // Keep the two end labels apart when the lines end close together.
  const gap = Math.abs(y(lastBase) - y(lastOurs)) < 18 ? (lastOurs >= lastBase ? 9 : -9) : 0;
  return (
    <svg className={s.svg} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Baseline ends at ${show(lastBase)}, with Move Together at ${show(lastOurs)}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line className={s.grid} x1={left} x2={w - right} y1={y(t)} y2={y(t)} />
          <text className={s.tick} x={left - 10} y={y(t) + 4} textAnchor="end">{show(t)}</text>
        </g>
      ))}
      <text className={s.tick} x={left} y={h - 4}>Week of {from}</text>
      <text className={s.tick} x={w - right} y={h - 4} textAnchor="end">Week of {to}</text>
      <polyline className={s.line} points={path(base)} />
      <polyline className={`${s.line} ${s.lineOurs}`} points={path(ours)} />
      <text className={s.end} x={w - right + 10} y={y(lastBase) + 5 + gap}>{show(lastBase)}</text>
      <text className={s.end} x={w - right + 10} y={y(lastOurs) + 5 - gap}>{show(lastOurs)}</text>
    </svg>
  );
}

function Legend({ baseline }: { baseline: string }) {
  return (
    <p className={s.legend}>
      <span><i className={s.key} />{baseline}</span>
      <span><i className={`${s.key} ${s.keyOurs}`} />With it (simulated)</span>
    </p>
  );
}

function Page({ d }: { d: Impact }) {
  const weeks = simulate(d);
  const a = d.assumptions;
  const from = dayMonth(weeks[0]!.week);
  const to = dayMonth(weeks[weeks.length - 1]!.week);
  const baseline = d.baseline.fromDataset ? `Without it (dataset, ${num(d.baseline.users)} people)` : "Without it (placeholder, dataset run pending)";
  const top = d.simulated.funnel[0]!.count;
  return (
    <div className={`${f.stage} ${s.stage}`}>
      <header className={f.header}>
        <p className={f.eyebrow}>Impact · {weeks.length} weeks before the demo, with and without Move Together</p>
        <h1 className={f.h1}>What the same weeks could look like with a companion that catches a slow week and a friend to go with.</h1>
      </header>

      <div className={s.tiles}>
        {d.simulated.headline.map((t) => (
          <section className={`${f.card} ${s.tile}`} key={t.label}>
            <p className={s.tileLabel}>{t.label}</p>
            <p className={s.tileValue}>{pct(t.value)}</p>
            <p className={s.tileNote}>{t.note}</p>
          </section>
        ))}
      </div>

      <div className={s.charts}>
        <section className={`${f.card} ${s.chart}`}>
          <div className={f.cardHead}>
            <h2 className={`${f.h2} ${s.title}`}>Steps a day</h2>
            <span className={f.tag}>Assumes {pct(a.stepsUpliftByLastWeek)} more by the last week</span>
          </div>
          <Legend baseline={baseline} />
          <Lines base={weeks.map((w) => w.steps)} ours={weeks.map((w) => w.stepsWith)} step={1000} show={num} from={from} to={to} />
        </section>
        <section className={`${f.card} ${s.chart}`}>
          <div className={f.cardHead}>
            <h2 className={`${f.h2} ${s.title}`}>People in a low week</h2>
            <span className={f.tag}>
              {pct(a.lowWeeksCaught)} caught early, assumes {pct(a.caughtWeeksTurnedRound)} turn round
            </span>
          </div>
          <Legend baseline={baseline} />
          <Lines base={weeks.map((w) => w.lowWeekShare)} ours={weeks.map((w) => w.lowWeekShareWith)} step={0.05} show={pct1} from={from} to={to} />
        </section>
      </div>

      <section className={`${f.card} ${s.funnel}`}>
        <div className={f.cardHead}>
          <h2 className={`${f.h2} ${s.title}`}>What the companion&apos;s proposals became</h2>
          <span className={f.tag}>Simulated cohort of {num(d.simulated.members)} members, as the tiles above</span>
        </div>
        <div className={s.steps}>
          {d.simulated.funnel.map((st) => (
            <div key={st.label}>
              <p className={s.stepLabel}>{st.label}</p>
              <p className={s.stepValue}>
                {num(st.count)} <span>{pct(st.count / top)}</span>
              </p>
              <div className={s.stepTrack}>
                <div className={s.stepBar} style={{ width: pct(st.count / top) }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className={f.footer}>
        <p className={f.footnote}>
          A low week: steps under 70% of the person&apos;s own previous four weeks. Nobody in the dataset used the app, so every blue line and
          every cohort number is simulated and the effect is illustrative.
        </p>
        <div className={f.footRow}>
          <span>{d.baseline.source}</span>
          <span>A hackathon prototype with made-up data. Not a product, not medical advice.</span>
        </div>
      </footer>
    </div>
  );
}

export default function ImpactPage() {
  const { data: d, error } = usePoll(api.impact, 10_000);
  return (
    <div className={f.root}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <Fitted>
        {d ? <Page d={d} /> : <div className={f.stage}><p className={f.wait}>{error ? "Waiting for the numbers" : ""}</p></div>}
      </Fitted>
    </div>
  );
}
