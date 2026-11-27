// Public landing page at the root. Static: anyone who scans a QR code without the app lands here.
export default function Landing() {
  return (
    <main>
      <h1>Hackathon prototype</h1>
      <p className="muted">A pack replaces this page with the product&apos;s landing page.</p>
      <div className="card">
        <p>
          <a href="/screen">Big screen</a> · <a href="/desk">Desk</a> · <a href="/api/health">Health</a>
        </p>
      </div>
    </main>
  );
}
