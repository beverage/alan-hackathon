// The public page at the root, written as a product page: the demo screen's QR leads here.
// Read-only: nothing here changes the demo. Same look as the club screen and the phone.
import s from "./landing.module.css";

export const metadata = { title: "Move Together" };

const FONTS =
  "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;800&family=Inter:wght@400;500&display=swap";

const FEATURES = [
  { title: "See who's going", body: "Your friends' sessions this week, at clubs near you. Join one with a tap, and they get a single invitation." },
  { title: "Check in together", body: "Scan a friend's phone when you arrive. Showing up together grows your streak and your Berries." },
  { title: "A companion that books for you", body: "It books, frees a spot and tells your friends, only within what you've allowed. You can undo anything it does." },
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
        Alan&apos;s back programme gets you moving in 14 days at home. Move Together keeps you going for months: with friends,
        at clubs near you, and a companion that does the booking.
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
