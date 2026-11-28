"use client";
// Fair play (thryve-plan T4), on the big screen: the same four groups under a steps ranking and under Move Together,
// a worked "why did I get this result?" example, and how early a slow week is caught. Totals over all users only:
// every dataset number comes from the route. A fixed 1440 x 810 stage, scaled to fit the window.
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@base/shared";
import { usePoll } from "@base/shared/poll";
import type { FairPlay } from "@base/shared";
import { examplePlayers, score, WINNING_SHARE } from "./example";
import s from "./fairplay.module.css";

const api = createClient("");
const W = 1440;
const H = 810;
const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const num = (x: number) => x.toLocaleString("en-US");

// The dataset's cluster names are technical: show a short plain name, keep the full one as a caption.
const PLAIN: Record<string, string> = {
  "Very active, steady activity": "Steady movers",
  "Fit, low resting HR, weekend active": "Weekend movers",
  "Night owl, irregular sleep times": "Night owls",
  "High resting HR, weekend couch": "Easy weekends",
};

function Fitted({ children }: { children: ReactNode }) {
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

function Bar({ value, kind }: { value: number; kind: "steps" | "ours" }) {
  return (
    <div className={s.track}>
      <div className={`${s.bar} ${kind === "steps" ? s.barSteps : s.barOurs}`} style={{ width: `calc((100% - 92px) * ${value})` }} />
      <span className={s.value}>{pct(value)}</span>
    </div>
  );
}

function Example() {
  const players = score(examplePlayers);
  const leader = players.find((p) => p.stepsRank === 1)!;
  return (
    <section className={`${s.card} ${s.example}`}>
      <div className={s.cardHead}>
        <h2 className={s.h2}>Why did I get this result?</h2>
        <span className={s.tag}>An example, made-up numbers</span>
      </div>
      <table className={s.table}>
        <thead>
          <tr>
            <th />
            <th>Usual a day</th>
            <th>This week</th>
            <th>Against usual</th>
            <th>Steps ranking</th>
            <th>Move Together</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p) => (
            <tr key={p.name}>
              <th>{p.name}</th>
              <td>{num(p.usual)}</td>
              <td>{num(p.thisWeek)}</td>
              <td>
                {num(p.thisWeek)} ÷ {num(p.usual)} = <b>{pct(p.ratio)}</b>
              </td>
              <td>{p.stepsRank === 1 ? "Wins" : `Ranks ${p.stepsRank}`}</td>
              <td className={p.winningWeek ? s.win : undefined}>{p.winningWeek ? "Winning week" : "Not this week"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={s.note}>
        Ranked by steps, {leader.name} wins and a 40% climb doesn&apos;t show. Against your own usual, {pct(WINNING_SHARE)} or more is a
        winning week. With us they both win: nobody has to lose.
      </p>
    </section>
  );
}

function Page({ f }: { f: FairPlay }) {
  const early = f.slowWeekMonTue;
  return (
    <div className={s.stage}>
      <header className={s.header}>
        <p className={s.eyebrow}>Fair play · the same {num(f.users)} people under two rules</p>
        <h1 className={s.h1}>Ranked by steps, the same people win. Measured against their own usual, every group wins most weeks.</h1>
      </header>

      <section className={`${s.card} ${s.chart}`}>
        <div className={s.rowHead}>
          <div />
          <div>
            <h2 className={s.h2}>A steps ranking</h2>
            <p className={s.sub}>Has the top steps in a random group of ten</p>
          </div>
          <div>
            <h2 className={`${s.h2} ${s.ours}`}>Move Together</h2>
            <p className={s.sub}>Weeks at {pct(WINNING_SHARE)} or more of their own usual</p>
          </div>
        </div>
        {f.clusters.map((c) => (
          <div className={s.row} key={c.name}>
            <div>
              <p className={s.group}>{PLAIN[c.name] ?? c.name}</p>
              <p className={s.caption}>
                <b>{pct(c.shareOfUsers)} of people</b>
              </p>
            </div>
            <Bar value={c.winsGroupOfTen} kind="steps" />
            <Bar value={c.winningWeekRate} kind="ours" />
          </div>
        ))}
      </section>

      <div className={s.bottom}>
        <Example />
        <section className={`${s.card} ${s.early}`}>
          <h2 className={s.h2}>Caught early</h2>
          <p className={s.earlyText}>
            By Wednesday morning, Monday and Tuesday already show <b>{pct(early.caught)}</b> of the slower weeks. A friend then gets a nudge
            to invite them along.
          </p>
          <p className={s.note}>
            It&apos;s a first guess: {pct(early.right)} of these flags turn out right, so a flag only ever leads to an invitation. Over{" "}
            {num(early.weeks)} weeks.
          </p>
        </section>
      </div>

      <footer className={s.footer}>
        <p className={s.footnote}>
          Groups as the dataset names them: {f.clusters.map((c) => `${PLAIN[c.name] ?? c.name} = “${c.name}”`).join(" · ")}
        </p>
        <div className={s.footRow}>
          <span>{f.source}</span>
          <span>A hackathon prototype with made-up data. Not a product, not medical advice.</span>
        </div>
      </footer>
    </div>
  );
}

export default function FairPlayPage() {
  const { data: f, error } = usePoll(api.fairPlay, 10_000);
  return (
    <div className={s.root}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <Fitted>
        {f ? <Page f={f} /> : <div className={s.stage}><p className={s.wait}>{error ? "Waiting for the numbers" : ""}</p></div>}
      </Fitted>
    </div>
  );
}
