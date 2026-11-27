import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Hackathon prototype" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <footer className="notice">A hackathon prototype with made-up data. Not a product, not medical advice.</footer>
      </body>
    </html>
  );
}
