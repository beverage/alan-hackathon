// The public page at the root, written as a product page: the demo screen's QR leads here.
// Read-only: nothing here changes the demo. Same look as the club screen and the phone.
import s from "./landing.module.css";

export const metadata = { title: "Move Together" };

const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;800&family=Inter:wght@400;500&display=swap";

const FEATURES = [
  { title: "Mo speaks first", body: "Mo notices a slow week on your watch, or a friend heading to a class, and offers one session that fits your plan and your calendar. Answer with a tap or by voice." },
  { title: "Mo does the booking", body: "It books, moves or frees a spot and tells your friends, only within what you've allowed. Everything it does is in a log, and you can undo it." },
  { title: "Check in together", body: "Scan a friend's phone when you arrive. Showing up together grows your shared streak and earns Berries." },
  { title: "You stay in charge", body: "Read and delete what Mo remembers, pause a week, or go incognito. Friends never see a reason." },
];

export default function Landing() {
  return (
    <main className={s.page}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <header className={s.band}>
        <span className={`${s.h} ${s.wordmark}`}>Move Together</span>
        <span className={s.tag}>Prototype</span>
      </header>
      <h1 className={`${s.h} ${s.headline}`}>Keep moving, together.</h1>
      <p className={s.lede}>
        A social app for moving with friends at clubs near you, with Mo: a companion that speaks first, remembers what
        suits you and does the booking.
      </p>
      <ol className={s.steps}>
        {FEATURES.map((st, i) => (
          <li key={st.title} className={s.step}>
            <span className={`${s.h} ${s.num}`}>{i + 1}</span>
            <h2 className={`${s.h} ${s.stepTitle}`}>{st.title}</h2>
            <p className={s.stepBody}>{st.body}</p>
          </li>
        ))}
      </ol>
      <p className={s.team}>Made at the Alan AI Health Hack by Alex, Hlib, Kyrylo and Sundar.</p>
      <p className={s.disclaimer}>A hackathon prototype with made-up data. Not an Alan product, and not medical advice.</p>
    </main>
  );
}
