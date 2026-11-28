// Runs once when the server starts: puts the demo clock back where the last step left it, so a redeploy or a restart
// mid-rehearsal keeps the demo's time.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { db } = await import("@base/db");
  const { loadClock } = await import("./src/server/clock.ts");
  await loadClock(db()).catch((e: Error) => console.warn(`demo clock not loaded, using DEMO_NOW: ${e.message}`));
}
