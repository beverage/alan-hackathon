// Runs once when the server starts: puts the demo clock back where the last step left it, so a redeploy or a restart
// mid-rehearsal keeps the demo's time, and works the pair streaks out at that time.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { db } = await import("@base/db");
  const { loadClock } = await import("./src/server/clock.ts");
  await loadClock(db()).catch((e: Error) => console.warn(`demo clock not loaded, using DEMO_NOW: ${e.message}`));
  // Streaks are worked out from the check-ins at the clock's week. A fresh database has only the seed's history, so
  // work them out once here too, not only at a reset or a clock step.
  const { saveStreaks } = await import("./src/server/move-together-streaks.ts");
  await saveStreaks(db()).catch((e: Error) => console.warn(`streaks not worked out: ${e.message}`));
}
