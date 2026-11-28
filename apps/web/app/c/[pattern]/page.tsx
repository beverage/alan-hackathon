// Where the club screen's QR lands on a phone without the app (spec 6). Static on purpose: it reads nothing and
// calls nothing, so nobody can change the demo's state from here. The prototype line comes from the root layout.
import type { Metadata } from "next";
import s from "./landing.module.css";

export const metadata: Metadata = { title: "Move Together" };

export default function ScannedCode() {
  return (
    <main className={s.page}>
      <h1 className={s.name}>Move Together</h1>
      <p className={s.line}>Open the app to check in.</p>
    </main>
  );
}
