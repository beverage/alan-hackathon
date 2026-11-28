// The public page at the root: what the deployed address shows, and the title screen before the demo.
// Read-only: nothing here changes the demo. Same look as the club screen and the phone.
import s from "./landing.module.css";

export const metadata = { title: "Move Together" };

const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;800&family=Inter:wght@400;500&display=swap";

const STEPS = [
  { title: "Go with friends", body: "See which friends are going to a session, book it, and they get one invitation to join." },
  { title: "Check in together", body: "Scan the club's code at the door. Showing up together grows your streak and your Berries." },
  { title: "A companion that acts for you", body: "It books, frees a spot and tells your friends, only within what you've allowed. Every action can be undone." },
];

export default function Landing() {
  return (
    <main className={s.page}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <header className={s.band}>
        <span className={`${s.h} ${s.wordmark}`}>Move Together</span>
        <span className={s.tag}>Hackathon prototype · made-up data</span>
      </header>
      <h1 className={`${s.h} ${s.headline}`}>
        Alan&apos;s back programme gets you moving in 14 days at home. We keep you moving for months, together.
      </h1>
      <ol className={s.steps}>
        {STEPS.map((st, i) => (
          <li key={st.title} className={s.step}>
            <span className={`${s.h} ${s.num}`}>{i + 1}</span>
            <h2 className={`${s.h} ${s.stepTitle}`}>{st.title}</h2>
            <p className={s.stepBody}>{st.body}</p>
          </li>
        ))}
      </ol>
      <p className={s.team}>Built in one day at the Alan AI Health Hack by Alex, Hlib, Kyrylo and Sundar.</p>
      <p className={s.disclaimer}>A hackathon prototype with made-up data. Not an Alan product, and not medical advice.</p>
    </main>
  );
}
